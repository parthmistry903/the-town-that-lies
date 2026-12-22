import type { RevealMode } from '../shared/reveal.ts';
import type { Surface } from './kit/builder.ts';
import type { Chunk } from './kit/pack.ts';

/**
 * public/town/s0.bin … s3.bin: gzip around [length of the header, header as JSON, meshopt streams].
 * Written by scripts/bake.ts, read by load.ts. This file knows only the shape, so both can share it.
 */
export interface ChunkHeader {
  slot: number;
  mode: RevealMode;
  surface: Surface;
  scale: number;
  offset: [number, number, number];
  vertices: number;
  indices: number;
  far: number;
  /** Bytes of the streams, in this order: position, normal, color, light, index, far index. */
  bytes: number[];
}
export interface FileHeader {
  /** Fingerprint of the geometry this light belongs to. */
  print: string;
  chunks: ChunkHeader[];
}

export interface Decoder {
  decodeVertexBuffer(target: Uint8Array, count: number, size: number, source: Uint8Array): void;
  decodeIndexBuffer(target: Uint8Array, count: number, size: number, source: Uint8Array): void;
}
export interface Encoder {
  encodeVertexBuffer(source: Uint8Array, count: number, size: number): Uint8Array;
  encodeIndexBuffer(source: Uint8Array, count: number, size: number): Uint8Array;
}

const bytes = (a: { buffer: ArrayBufferLike; byteOffset: number; byteLength: number }) =>
  new Uint8Array(a.buffer, a.byteOffset, a.byteLength);

export const encodeSection = (chunks: readonly Chunk[], print: string, e: Encoder): Uint8Array => {
  const streams: Uint8Array[] = [];
  const header: FileHeader = {
    print,
    chunks: chunks.map((c) => {
      const n = c.position.length / 4;
      const own = [
        e.encodeVertexBuffer(bytes(c.position), n, 8),
        e.encodeVertexBuffer(bytes(c.normal), n, 4),
        e.encodeVertexBuffer(c.color, n, 4),
        e.encodeVertexBuffer(c.light, n, 4),
        e.encodeIndexBuffer(bytes(c.index), c.index.length, 4),
        e.encodeIndexBuffer(bytes(c.far), c.far.length, 4),
      ];
      streams.push(...own);
      const { slot, mode, surface, scale, offset } = c;
      return {
        slot,
        mode,
        surface,
        scale,
        offset,
        vertices: n,
        indices: c.index.length,
        far: c.far.length,
        bytes: own.map((s) => s.length),
      };
    }),
  };
  const text = new TextEncoder().encode(JSON.stringify(header));
  const out = new Uint8Array(4 + text.length + streams.reduce((n, s) => n + s.length, 0));
  new DataView(out.buffer).setUint32(0, text.length, true);
  out.set(text, 4);
  let at = 4 + text.length;
  for (const s of streams) {
    out.set(s, at);
    at += s.length;
  }
  return out;
};

export const decodeSection = (data: Uint8Array, d: Decoder): { print: string; chunks: Chunk[] } => {
  const size = new DataView(data.buffer, data.byteOffset).getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(data.subarray(4, 4 + size))) as FileHeader;
  let at = 4 + size;
  const chunks = header.chunks.map((h): Chunk => {
    const next = (i: number) => {
      const part = data.subarray(at, at + (h.bytes[i] as number));
      at += h.bytes[i] as number;
      return part;
    };
    const vertex = (target: Int16Array | Int8Array | Uint8Array, stride: number, i: number) =>
      d.decodeVertexBuffer(bytes(target), h.vertices, stride, next(i));
    const position = new Int16Array(h.vertices * 4);
    const normal = new Int8Array(h.vertices * 4);
    const color = new Uint8Array(h.vertices * 4);
    const light = new Uint8Array(h.vertices * 4);
    vertex(position, 8, 0);
    vertex(normal, 4, 1);
    vertex(color, 4, 2);
    vertex(light, 4, 3);
    const index = new Uint32Array(h.indices);
    d.decodeIndexBuffer(bytes(index), h.indices, 4, next(4));
    const far = new Uint32Array(h.far);
    d.decodeIndexBuffer(bytes(far), h.far, 4, next(5));
    const { slot, mode, surface, scale, offset } = h;
    return { slot, mode, surface, scale, offset, position, normal, color, light, index, far };
  });
  return { print: header.print, chunks };
};
