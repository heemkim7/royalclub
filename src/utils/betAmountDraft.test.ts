import assert from 'node:assert/strict';
import test from 'node:test';
import { commitBetDraft, sanitizeBetDraft } from './betAmountDraft.ts';

test('sanitizeBetDraft keeps only digits so the field can be cleared while typing', () => {
  assert.equal(sanitizeBetDraft('2000'), '2000');
  assert.equal(sanitizeBetDraft('2,000'), '2000');
  assert.equal(sanitizeBetDraft(''), '');
  assert.equal(sanitizeBetDraft('50a0b0'), '5000');
});

test('commitBetDraft clamps only when editing finishes', () => {
  assert.equal(commitBetDraft('', 2000, 10000), 2000);
  assert.equal(commitBetDraft('5', 2000, 10000), 2000);
  assert.equal(commitBetDraft('5000', 2000, 10000), 5000);
  assert.equal(commitBetDraft('99999', 2000, 10000), 10000);
});
