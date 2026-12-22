import { CanvasTexture, SRGBColorSpace } from 'three';

/**
 * One painted sheet per person, like the paint on an old wooden toy.
 * Rows from the top: body, head, plain colours for limbs, one free strip for a card or a prop.
 */
export const SHEET_W = 1024;
export const SHEET_H = 1280;
const BODY = { y: 0, h: 590 } as const;
const HEAD = { y: 600, h: 380 } as const;
/** Height of the eyes in the head's row, from the top, and how many head radii the row covers. */
const EYE_LINE = 1.06 / 2.08;
const HEAD_UNITS = 2.08 * 1.08;
const SWATCH = { y: 984, h: 36, w: 64 } as const;
export const EXTRA = { y: 1024, h: 256 } as const;

/** Texture coordinates. v is counted from the bottom, as in three.js. */
export const uvBody = (u: number, v: number): readonly [number, number] => [u, 1 - (BODY.y + (1 - v) * BODY.h) / SHEET_H];
export const uvHead = (u: number, v: number): readonly [number, number] => [u, 1 - (HEAD.y + (1 - v) * HEAD.h) / SHEET_H];
export const uvSwatch = (i: number): readonly [number, number] => [
  ((i + 0.5) * SWATCH.w) / SHEET_W,
  1 - (SWATCH.y + SWATCH.h / 2) / SHEET_H,
];
/** x, y in 0..1 of the free strip, y up. */
export const uvExtra = (x: number, y: number): readonly [number, number] => [x, 1 - (EXTRA.y + (1 - y) * EXTRA.h) / SHEET_H];

export interface Face {
  skin: string;
  hair: string;
  mouth: 'smile' | 'flat' | 'calm' | 'sad' | 'warm';
  moustache?: 'curled' | 'thick' | 'thin';
  beard?: string;
  /** 1 = big and round, .7 = narrow. */
  eyes?: number;
  /** Radians, positive lifts the outer end. */
  brow?: number;
  browWidth?: number;
  /** Where the eyes look, -1..1. */
  look?: number;
  noseRing?: boolean;
  bindi?: string;
  parting?: boolean;
  /** Bald heads and heads under a cap keep only the sides. */
  hairline?: number;
  long?: boolean;
  line?: string;
}

const INK = '#1a0f0c';

export class Painter {
  readonly canvas = document.createElement('canvas');
  readonly c: CanvasRenderingContext2D;
  private readonly bottom: number;
  private readonly top: number;

  /** bottom and top: lowest and highest point of the body in metres. scale .5 on small machines. */
  constructor(bottom: number, top: number, scale = 1) {
    this.canvas.width = SHEET_W * scale;
    this.canvas.height = SHEET_H * scale;
    this.bottom = bottom;
    this.top = top;
    this.c = this.canvas.getContext('2d') as CanvasRenderingContext2D;
    this.c.scale(scale, scale);
    this.c.lineCap = 'round';
    this.c.lineJoin = 'round';
    this.swatch(15, '#ffffff');
  }

  texture(): CanvasTexture {
    const t = new CanvasTexture(this.canvas);
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }

  swatch(i: number, color: string): void {
    this.c.fillStyle = color;
    this.c.fillRect(i * SWATCH.w, SWATCH.y - 3, SWATCH.w, SWATCH.h + 6);
  }

  // The body. Angles in radians, 0 is the front, positive is the person's right hand side. Heights in metres.
  private x(a: number): number {
    return SHEET_W / 2 + (a / (Math.PI * 2)) * SHEET_W;
  }
  private y(m: number): number {
    // Never outside the body's own rows: the head and the plain colours come right below.
    const h = Math.min(this.top, Math.max(this.bottom, m));
    return BODY.y + ((this.top - h) / (this.top - this.bottom)) * BODY.h;
  }
  band(from: number, to: number, color: string): void {
    this.c.fillStyle = color;
    this.c.fillRect(0, this.y(to), SHEET_W, this.y(from) - this.y(to) + 1);
  }
  panel(a0: number, a1: number, from: number, to: number, color: string): void {
    this.c.fillStyle = color;
    this.c.fillRect(this.x(a0), this.y(to), this.x(a1) - this.x(a0), this.y(from) - this.y(to));
  }
  /** Freely shaped area or line through [angle, height] points. */
  shape(points: readonly (readonly [a: number, m: number])[], fill: string | null, stroke?: string, width = 4): void {
    const { c } = this;
    c.beginPath();
    points.forEach(([a, m], i) => {
      if (i === 0) c.moveTo(this.x(a), this.y(m));
      else c.lineTo(this.x(a), this.y(m));
    });
    if (fill) {
      c.closePath();
      c.fillStyle = fill;
      c.fill();
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = width;
      c.stroke();
    }
  }
  dots(m: number, n: number, r: number, color: string): void {
    this.c.fillStyle = color;
    for (let i = 0; i < n; i++) {
      this.c.beginPath();
      this.c.arc(((i + 0.5) / n) * SHEET_W, this.y(m), r, 0, Math.PI * 2);
      this.c.fill();
    }
  }
  dot(a: number, m: number, r: number, color: string): void {
    this.c.fillStyle = color;
    this.c.beginPath();
    this.c.arc(this.x(a), this.y(m), r, 0, Math.PI * 2);
    this.c.fill();
  }
  zigzag(from: number, to: number, n: number, color: string): void {
    const { c } = this;
    const w = SHEET_W / n;
    c.fillStyle = color;
    c.beginPath();
    for (let i = 0; i < n; i++) {
      c.moveTo(i * w, this.y(from));
      c.lineTo((i + 0.5) * w, this.y(to));
      c.lineTo((i + 1) * w, this.y(from));
    }
    c.fill();
  }

  head(f: Face): void {
    const { c } = this;
    c.save();
    c.beginPath();
    c.rect(0, HEAD.y - 4, SHEET_W, HEAD.h + 8);
    c.clip();
    c.fillStyle = f.skin;
    c.fillRect(0, HEAD.y - 4, SHEET_W, HEAD.h + 8);
    // One unit is the radius of the head. The eyes are at 0, up is negative.
    c.translate(SHEET_W / 2, HEAD.y + HEAD.h * EYE_LINE);
    c.scale(SHEET_W / (Math.PI * 2), HEAD.h / HEAD_UNITS);
    this.hair(f);
    this.face(f);
    c.restore();
  }

  private hair(f: Face): void {
    const { c } = this;
    const top = f.hairline ?? 0.72;
    c.fillStyle = f.hair;
    c.beginPath();
    c.moveTo(-3.3, -2);
    c.lineTo(-3.3, f.long ? 1.4 : 0.62);
    c.lineTo(-1.55, f.long ? 1.2 : 0.5);
    c.quadraticCurveTo(-1.32, 0.12, -1.24, -0.12);
    c.quadraticCurveTo(-1.12, -top * 0.75, -0.62, -top);
    if (f.parting) {
      c.quadraticCurveTo(-0.2, -top * 1.12, 0, -top * 1.5);
      c.quadraticCurveTo(0.2, -top * 1.12, 0.62, -top);
    } else c.quadraticCurveTo(0, -top * 1.16, 0.62, -top);
    c.quadraticCurveTo(1.12, -top * 0.75, 1.24, -0.12);
    c.quadraticCurveTo(1.32, 0.12, 1.55, f.long ? 1.2 : 0.5);
    c.lineTo(3.3, f.long ? 1.4 : 0.62);
    c.lineTo(3.3, -2);
    c.closePath();
    c.fill();
    if (f.beard) {
      c.fillStyle = f.beard;
      c.beginPath();
      c.moveTo(-1.3, 0.1);
      c.quadraticCurveTo(-0.95, 0.5, -0.42, 0.5);
      c.quadraticCurveTo(0, 0.42, 0.42, 0.5);
      c.quadraticCurveTo(0.95, 0.5, 1.3, 0.1);
      c.lineTo(1.4, 1.6);
      c.lineTo(-1.4, 1.6);
      c.closePath();
      c.fill();
    }
  }

  private face(f: Face): void {
    const { c } = this;
    const ink = f.line ?? INK;
    const open = f.eyes ?? 1;
    // Rosy cheeks, as on every old doll
    for (const s of [-1, 1]) {
      const g = c.createRadialGradient(s * 0.62, 0.34, 0, s * 0.62, 0.34, 0.27);
      g.addColorStop(0, 'rgba(190,50,30,.42)');
      g.addColorStop(1, 'rgba(190,50,30,0)');
      c.fillStyle = g;
      c.fillRect(s * 0.62 - 0.3, 0.04, 0.6, 0.6);
    }
    for (const s of [-1, 1]) {
      c.save();
      c.translate(s * 0.42, 0);
      c.scale(s, 1);
      const almond = () => {
        c.beginPath();
        c.moveTo(-0.23, 0.05);
        c.bezierCurveTo(-0.12, -0.18 * open, 0.12, -0.19 * open, 0.27, -0.02);
        c.bezierCurveTo(0.12, 0.14 * open, -0.1, 0.15 * open, -0.23, 0.05);
      };
      almond();
      c.fillStyle = '#e0cfae';
      c.fill();
      c.save();
      c.clip();
      const look = (f.look ?? 0) * 0.1 * s;
      c.fillStyle = '#3a1c0e';
      c.beginPath();
      c.arc(0.015 + look, -0.015, 0.132, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#0c0605';
      c.beginPath();
      c.arc(0.015 + look, -0.02, 0.07, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#fffbe9';
      c.beginPath();
      c.arc(0.015 + look + 0.045 * s, -0.065, 0.026, 0, Math.PI * 2);
      c.fill();
      c.restore();
      // Kohl: a fine line below, a strong one above that runs out to the side
      almond();
      c.strokeStyle = ink;
      c.lineWidth = 0.022;
      c.stroke();
      c.beginPath();
      c.moveTo(-0.24, 0.055);
      c.bezierCurveTo(-0.12, -0.19 * open, 0.12, -0.2 * open, 0.27, -0.025);
      c.lineTo(0.37, -0.07);
      c.lineWidth = 0.05;
      c.stroke();
      // Brow
      c.beginPath();
      const lift = Math.tan(f.brow ?? 0.1) * 0.5;
      c.moveTo(-0.25, -0.27 + lift * 0.4);
      c.quadraticCurveTo(0.05, -0.42 - lift * 0.3, 0.36, -0.27 - lift * 0.6);
      c.lineWidth = f.browWidth ?? 0.055;
      c.stroke();
      c.restore();
    }
    // Nose: two small strokes under the carved one
    c.strokeStyle = ink;
    c.lineWidth = 0.022;
    for (const s of [-1, 1]) {
      c.beginPath();
      c.arc(s * 0.085, 0.3, 0.05, s > 0 ? -0.4 : Math.PI - 1.4, s > 0 ? 1.4 : Math.PI + 0.4);
      c.stroke();
    }
    if (f.noseRing) {
      c.strokeStyle = '#e8b64a';
      c.lineWidth = 0.03;
      c.beginPath();
      c.arc(0.17, 0.35, 0.075, 0, Math.PI * 2);
      c.stroke();
    }
    if (f.bindi) {
      c.fillStyle = f.bindi;
      c.beginPath();
      c.arc(0, -0.3, 0.05, 0, Math.PI * 2);
      c.fill();
    }
    this.mouth(f, ink);
    if (f.moustache) {
      c.fillStyle = f.hair;
      for (const s of [-1, 1]) {
        c.save();
        c.scale(s, 1);
        c.translate(0, -0.045);
        c.beginPath();
        c.moveTo(0, 0.42);
        if (f.moustache === 'curled') {
          c.bezierCurveTo(0.12, 0.36, 0.28, 0.42, 0.42, 0.45);
          c.bezierCurveTo(0.56, 0.47, 0.62, 0.36, 0.54, 0.28);
          c.bezierCurveTo(0.74, 0.32, 0.68, 0.58, 0.42, 0.56);
          c.bezierCurveTo(0.24, 0.56, 0.1, 0.54, 0, 0.5);
        } else if (f.moustache === 'thick') {
          c.bezierCurveTo(0.14, 0.34, 0.34, 0.42, 0.44, 0.62);
          c.bezierCurveTo(0.28, 0.6, 0.12, 0.6, 0, 0.55);
        } else {
          c.bezierCurveTo(0.12, 0.4, 0.26, 0.43, 0.38, 0.5);
          c.bezierCurveTo(0.24, 0.49, 0.1, 0.48, 0, 0.47);
        }
        c.fill();
        c.restore();
      }
    }
  }

  private mouth(f: Face, ink: string): void {
    const { c } = this;
    const red = '#9c2a1c';
    c.strokeStyle = ink;
    c.lineWidth = 0.034;
    c.beginPath();
    if (f.mouth === 'smile') {
      // Wide, with a row of teeth: a little too friendly
      c.moveTo(-0.5, 0.55);
      c.quadraticCurveTo(0, 0.72, 0.5, 0.55);
      c.quadraticCurveTo(0.28, 1.1, 0, 1.1);
      c.quadraticCurveTo(-0.28, 1.1, -0.5, 0.55);
      c.fillStyle = red;
      c.fill();
      c.save();
      c.clip();
      c.fillStyle = '#f6edd6';
      c.fillRect(-0.55, 0.5, 1.1, 0.4);
      c.strokeStyle = 'rgba(40,20,14,.45)';
      c.lineWidth = 0.012;
      for (let i = -3; i <= 3; i++) {
        c.beginPath();
        c.moveTo(i * 0.115, 0.5);
        c.lineTo(i * 0.11, 0.9);
        c.stroke();
      }
      c.restore();
      c.beginPath();
      c.moveTo(-0.57, 0.48);
      c.quadraticCurveTo(-0.52, 0.55, -0.5, 0.55);
      c.quadraticCurveTo(0, 0.72, 0.5, 0.55);
      c.quadraticCurveTo(0.52, 0.55, 0.57, 0.48);
      c.moveTo(-0.5, 0.56);
      c.quadraticCurveTo(-0.28, 1.11, 0, 1.11);
      c.quadraticCurveTo(0.28, 1.11, 0.5, 0.56);
      c.stroke();
      return;
    }
    const bend = f.mouth === 'flat' ? 0 : f.mouth === 'sad' ? -0.07 : f.mouth === 'warm' ? 0.13 : 0.06;
    const wide = f.mouth === 'flat' ? 0.32 : f.mouth === 'warm' ? 0.3 : 0.22;
    c.moveTo(-wide, 0.7 - bend * 0.5);
    c.quadraticCurveTo(-0.08, 0.63 + bend * 0.3, 0, 0.67 + bend * 0.3);
    c.quadraticCurveTo(0.08, 0.63 + bend * 0.3, wide, 0.7 - bend * 0.5);
    c.quadraticCurveTo(0, 0.8 + bend * 1.6, -wide, 0.7 - bend * 0.5);
    c.fillStyle = red;
    if (f.mouth !== 'flat') c.fill();
    c.beginPath();
    c.moveTo(-wide - 0.03, 0.7 - bend * 0.6);
    c.quadraticCurveTo(0, 0.7 + bend * 1.2, wide + 0.03, 0.7 - bend * 0.6);
    c.stroke();
  }
}
