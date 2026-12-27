import assert from 'node:assert/strict';
import test from 'node:test';
import { ActionQueue } from './actionQueue.ts';
import { finishReplacedClip } from './replacedClip.ts';

test('replacing a dealer pitch does not cut off an opponent reaction', () => {
  const queue = new ActionQueue();
  queue.request(-1, 'deal_right');
  queue.request(3, 'call_raise');
  // The next street starts before deal_right ends, so the ended event never fires.
  const next = finishReplacedClip(queue, -1, 'deal_right', 'burn');
  assert.equal(next, null);
  assert.equal(queue.current, null);
  assert.equal(queue.seatClip(3)?.clip, 'call_raise');
});

test('restarting the same pitch does not drop the active clip', () => {
  const queue = new ActionQueue();
  queue.request(-1, 'deal_left');
  const next = finishReplacedClip(queue, -1, 'deal_left', 'deal_left');
  assert.equal(next, null);
  assert.equal(queue.current?.clip, 'deal_left');
});
