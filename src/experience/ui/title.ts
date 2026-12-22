import { TITLE } from '../../content/copy.ts';
import { parseDevFlags } from '../../shared/dev.ts';

/** Simple for now: one button. The real title comes in B2.5. It must never import three.js. */
let onStart: (() => void) | null = null;
let ready = false;
let button: HTMLButtonElement | null = null;

export const title = {
  /** The town is ready. The callback runs on the click. */
  arm(start: () => void): void {
    onStart = start;
    ready = true;
    if (button) {
      button.disabled = false;
      button.textContent = TITLE.start;
    }
  },
};

export const mountTitle = (): void => {
  const ui = document.querySelector('#ui');
  if (!ui || parseDevFlags(location.search).shot) return;
  button = document.createElement('button');
  button.disabled = !ready;
  button.textContent = ready ? TITLE.start : TITLE.loading;
  button.style.cssText = 'position:absolute;left:50%;bottom:12%;transform:translateX(-50%);pointer-events:auto;padding:14px 22px';
  button.addEventListener('click', () => {
    button?.remove();
    onStart?.();
  });
  ui.append(button);
};
