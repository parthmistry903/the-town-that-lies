import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { decodeSection } from './file.ts';
import type { Chunk } from './kit/pack.ts';

/** One section of the street, from the small file to numbers the graphics card can use. */
export const loadSection = async (section: number, onBytes: (n: number) => void): Promise<Chunk[]> => {
  const answer = await fetch(`/town/s${section}.bin`);
  // A dev server answers unknown files with the page itself
  if (!answer.ok || !answer.body || (answer.headers.get('content-type') ?? '').includes('html'))
    throw new Error(`Section ${section} is missing`);
  const counted = answer.body.pipeThrough(
    new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
      transform(part, out) {
        onBytes(part.byteLength);
        out.enqueue(part);
      },
    }),
  );
  const plain = await new Response(counted.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  await MeshoptDecoder.ready;
  return decodeSection(new Uint8Array(plain), MeshoptDecoder).chunks;
};
