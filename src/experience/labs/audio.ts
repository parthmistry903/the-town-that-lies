import type { CreateLab } from '../../shared/api.ts';
import { Emitter, type TownEvents } from '../../shared/events.ts';
import { SOUNDS, Sound } from '../audio/sound.ts';
import { el } from '../ui/dom.ts';

/** A button for every sound. */
export const createLab: CreateLab = () => {
  const sound = new Sound(new Emitter<TownEvents>(), true, []);
  const button = (label: string, fn: () => void) => {
    const b = el('button', { type: 'button', style: 'padding:8px 12px' }, label);
    b.addEventListener('click', fn);
    return b;
  };
  document.querySelector('#title')?.remove();
  document.querySelector('#ui')?.append(
    el(
      'div',
      { style: 'pointer-events:auto;display:flex;flex-wrap:wrap;gap:8px;padding:24px;color:#000' },
      button('START', () => sound.start()),
      button('drone', () => sound.beginDrone()),
      button('whole melody', () => sound.wholeMelody()),
      button('hush', () => sound.hush(2.5)),
      ...Object.keys(SOUNDS).map((name) => button(name, () => sound.play(name, 'melody', 0.7))),
    ),
  );
  return { update: (f) => sound.update(f.dt, { x: 0, z: 0, yaw: 0, speed: 0, raise: 0 }, 0) };
};
