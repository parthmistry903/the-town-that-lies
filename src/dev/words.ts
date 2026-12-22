import { CanvasTexture, SRGBColorSpace } from 'three';

/** A plain board texture for grey tests. The painted signs of the real town live in src/world/atlas/. */
export const wordTexture = (lines: readonly string[], back: string, ink: string, w: number, h: number): CanvasTexture => {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = Math.round((1024 * h) / w);
  const g = canvas.getContext('2d') as CanvasRenderingContext2D;
  g.fillStyle = back;
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = ink;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const step = canvas.height / (lines.length + 0.4);
  lines.forEach((line, i) => {
    g.font = `700 ${Math.min(step * 0.7, 1500 / line.length)}px Georgia, serif`;
    g.fillText(line, 512, step * (i + 0.7), 960);
  });
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
};
