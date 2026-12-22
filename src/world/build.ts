import { mulberry32 } from '../shared/math.ts';
import { MeshBuilder } from './kit/builder.ts';
import { lampArm } from './kit/street.ts';
import { LAMPS } from './lamps.ts';
import { LOTS } from './lots.ts';
import { MAT } from './materials/ids.ts';
import { loanChain } from './places/chain.ts';
import { flanks, gate } from './places/gate.ts';
import { house } from './places/house.ts';
import { houseForSale, lowWall } from './places/sale.ts';

const SPECIAL = new Set(['W0', 'E0', 'W3', 'HOUSE']);

/** The whole street as plain numbers. The same in Node (light baking) and in the browser. */
export const buildTown = (): MeshBuilder[] => {
  const out: MeshBuilder[] = [];
  const add = (seed: number, fn: (b: MeshBuilder) => void) => {
    const b = new MeshBuilder(mulberry32(seed));
    fn(b);
    out.push(b);
  };
  add(1, flanks);
  add(2, gate);
  add(3, houseForSale);
  add(4, lowWall);
  for (const l of LOTS) if (!SPECIAL.has(l.id)) add(l.seed, (b) => house(b, l));
  add(5, (b) => {
    for (const lamp of LAMPS)
      if (lamp.kind === 'arm' && lamp.out)
        b.at(...lamp.pos, () => lampArm(b, lamp.reach ?? 0.4), { y: Math.atan2(lamp.out[0], lamp.out[1]) });
  });
  add(6, ground);
  add(7, (b) => loanChain(b.surface('chain')));
  return out;
};

/** The street itself: a grid fine enough to hold the pools of light. */
const ground = (b: MeshBuilder): void => {
  b.paint(MAT.stone, '#6B645C', 0);
  const strip = (x0: number, x1: number, z0: number, z1: number, cell = 0.42) =>
    b.plane([x0, 0, z0], [x1 - x0, 0, 0], [0, 0, z1 - z0], cell);
  b.surface('ground');
  strip(-2.65, 2.65, 9, -20);
  strip(-2.65, 4.25, -20, -29);
  strip(-2.65, 2.65, -29, -37);
  strip(-3.85, 2.65, -37, -47);
  strip(-2.65, 2.65, -47, -52);
  strip(-2.25, 2.25, -70, -96.1);
  b.surface('square');
  strip(-9.05, 9.05, -52, -70);
  b.surface('town');
};
