import { mulberry32 } from '../shared/math.ts';
import { MeshBuilder } from './kit/builder.ts';
import { lampArm } from './kit/street.ts';
import { LAMPS } from './lamps.ts';
import { LOTS } from './lots.ts';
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
  return out;
};
