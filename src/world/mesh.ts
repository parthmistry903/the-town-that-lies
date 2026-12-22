import {
  BufferAttribute,
  BufferGeometry,
  InterleavedBuffer,
  InterleavedBufferAttribute,
  type Material,
  Mesh,
  Sphere,
  Vector3,
} from 'three';
import { markMesh } from '../shared/reveal.ts';
import type { Chunk } from './kit/pack.ts';

/** Small numbers from the file, straight to the graphics card. */
export const chunkGeometry = (c: Chunk): BufferGeometry => {
  const g = new BufferGeometry();
  const position = new InterleavedBuffer(c.position, 4);
  g.setAttribute('position', new InterleavedBufferAttribute(position, 3, 0));
  g.setAttribute('aDir', new InterleavedBufferAttribute(position, 1, 3));
  const normal = new InterleavedBuffer(c.normal, 4);
  g.setAttribute('normal', new InterleavedBufferAttribute(normal, 3, 0, true));
  g.setAttribute('aExtra', new InterleavedBufferAttribute(normal, 1, 3, true));
  g.setAttribute('aColor', new BufferAttribute(c.color, 4, true));
  g.setAttribute('aLight', new BufferAttribute(c.light, 4, true));
  const small = c.position.length / 4 < 65536;
  g.setIndex(new BufferAttribute(small ? new Uint16Array(c.index) : c.index, 1));
  let r = 0;
  for (let i = 0; i < c.position.length; i += 4)
    r = Math.max(r, Math.hypot(c.position[i] as number, c.position[i + 1] as number, c.position[i + 2] as number));
  g.boundingSphere = new Sphere(new Vector3(), r + 0.1 / c.scale);
  return g;
};

export const chunkMesh = (c: Chunk, material: Material): Mesh => {
  const mesh = new Mesh(chunkGeometry(c), material);
  mesh.scale.setScalar(c.scale);
  mesh.position.set(...c.offset);
  mesh.receiveShadow = true;
  mesh.castShadow = c.surface === 'town' || c.surface === 'chain';
  if (c.mode !== 'neutral') markMesh(mesh, c.mode);
  mesh.name = `${c.slot}|${c.mode}|${c.surface}`;
  if (c.far.length < c.index.length) {
    // Same corners, fewer triangles. The world swaps them by distance.
    const near = mesh.geometry;
    const far = new BufferGeometry();
    for (const [name, a] of Object.entries(near.attributes)) far.setAttribute(name, a);
    far.setIndex(new BufferAttribute(near.index?.array instanceof Uint16Array ? new Uint16Array(c.far) : c.far, 1));
    far.boundingSphere = near.boundingSphere;
    mesh.userData['near'] = near;
    mesh.userData['far'] = far;
  }
  mesh.updateMatrixWorld();
  mesh.matrixAutoUpdate = false;
  return mesh;
};
