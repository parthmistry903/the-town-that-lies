/** What a surface is made of. The town shader and the kit share these numbers. */
export const MAT = {
  plaster: 0,
  wood: 1,
  paint: 2,
  stone: 3,
  tile: 4,
  brass: 5,
  iron: 6,
  cloth: 7,
  glow: 8,
  paper: 9,
  /** Foliage and rope: dull, soft edges */
  fibre: 10,
  /** Smooth baked colour on iron or clay: letter box, jars. No grain, no chips */
  enamel: 11,
} as const;
export type MatId = (typeof MAT)[keyof typeof MAT];
