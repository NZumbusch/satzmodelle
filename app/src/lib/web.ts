// The browser version (iPhone, iPad, computer): offline use, sound on Apple devices, a lasting memory. Nothing here runs in the Android app.
import { audioContext, audioStarted } from './player';

type Session = { type: string };
const session = () => (navigator as unknown as { audioSession?: Session }).audioSession;

/** Apple: music plays although the ringer is off; while recording the microphone needs its own kind. */
export function soundFor(kind: 'playback' | 'play-and-record') {
  const s = session();
  try { if (s) s.type = kind; } catch { /* the default stays */ }
}

/** iPad browsers call themselves Macintosh. */
export const isApplePhone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
export const isInstalled = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

export function initWeb() {
  soundFor('playback');
  // a call or a locked screen interrupts the sound; the next touch brings it back
  const wake = () => { if (audioStarted() && audioContext().state !== 'running') audioContext().resume().catch(() => {}); };
  for (const e of ['pointerup', 'keydown']) addEventListener(e, wake, { capture: true, passive: true });
  navigator.storage?.persist?.().catch(() => {});
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready)
    .then((r) => r.active?.postMessage('samples')).catch((e) => console.warn('not available offline', e));
}
