import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { lampUniforms, sampleLamps } from '../../../src/experience/characters/lit.ts';

const world = { lightAt: () => ({ color: [0.4, 0.2, 0.05] as [number, number, number], dir: [1, 0, 0] as [number, number, number] }) };
const change = { gain: 1.8, front: new Vector3(0, 0, 1), mix: 0.3 };

test('the street in motion has the same light as a still picture', () => {
  const still = lampUniforms();
  sampleLamps(still, world, 0, 0, 0, 1, change);
  const moving = lampUniforms();
  for (let i = 0; i < 600; i++) sampleLamps(moving, world, 0, 0, 0, 0.05, change);
  expect(moving.uLampColor.value.distanceTo(still.uLampColor.value)).toBeLessThan(0.001);
  expect(moving.uLampDir.value.distanceTo(still.uLampDir.value)).toBeLessThan(0.01);
  expect(still.uLampColor.value.x).toBeCloseTo(0.72);
});
