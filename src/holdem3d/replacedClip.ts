import type { ActionQueue, QueuedAction } from './actionQueue.ts';

/**
 * A practice street often starts the next dealer pitch before the previous
 * clip ends. The ended event never fires, so the queue stays locked unless
 * the replaced clip is finished explicitly.
 */
export function finishReplacedClip(
  queue: ActionQueue,
  seat: number,
  previousClip: string,
  nextClip: string
): QueuedAction | null {
  if (!previousClip || previousClip === nextClip) return null;
  if (previousClip === 'idle' || previousClip === 'neutral') return null;
  if (queue.current?.seat !== seat || queue.current.clip !== previousClip) return null;
  return queue.finish(seat, previousClip);
}
