import { mountTitle } from './experience/ui/title.ts';
import { parseDevFlags } from './shared/dev.ts';

/** The small entry. The title is on screen before any 3D code is asked for. Never import three.js here. */
const dev = parseDevFlags(location.search);
if (!dev.lab) mountTitle();

const hasWebgl2 = (): boolean => {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return gl !== null;
  } catch {
    return false;
  }
};

const start = async (): Promise<void> => {
  const stage = document.querySelector<HTMLElement>('#stage');
  if (!stage) return;
  if (!hasWebgl2()) {
    document.documentElement.dataset['webgl'] = 'none';
    return;
  }
  const { startApp } = await import('./engine/app.ts');
  await startApp(stage, dev);
};

start().catch((error: unknown) => {
  // The interface listens to this attribute and offers the text version.
  document.documentElement.dataset['webgl'] = 'failed';
  console.error(error);
});

// Visit counter, only on the live address
if (location.hostname === 'town.parthmistry.me')
  document.head.append(Object.assign(document.createElement('script'), { src: '/v/v.js', async: true }));
