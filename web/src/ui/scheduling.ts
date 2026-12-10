/**
 * Preact runs effects (`useEffect`) after the next frame. Here they run on the next task instead,
 * holding a work token until they have run, so that the idle tracker (STEPS.md 5.2) sees them and no
 * effect waits for a frame that a hidden page never draws.
 */
import { options } from 'preact';
import type { Work } from '../ports/work';

export function scheduleEffectsAsWork(work: Work): void {
  options.requestAnimationFrame = (callback: () => void) => {
    const end = work.begin('ui: effects');
    const channel = new MessageChannel();
    channel.port1.onmessage = () => {
      channel.port1.close();
      try {
        callback();
      } finally {
        end();
      }
    };
    channel.port2.postMessage(null);
  };
}
