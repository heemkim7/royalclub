import assert from 'node:assert/strict';
import test from 'node:test';
import { heroHoleZ, layoutRoyalMirage, seatBoxesOverlap } from './layout.ts';

test('desktop 1280x720 keeps dealer, every opponent, hero, board, and action bar inside the frame', () => {
  const layout = layoutRoyalMirage(1280, 720, 5);
  assert.equal(layout.kind, 'desktop');
  assert.equal(layout.opponents.length, 5);
  for (const box of [layout.dealer, layout.hero, layout.board, layout.actionBar, ...layout.opponents]) {
    assert.ok(box.left >= 0, `${box.id} left`);
    assert.ok(box.top >= 0, `${box.id} top`);
    assert.ok(box.left + box.width <= 1280, `${box.id} right`);
    assert.ok(box.top + box.height <= 720, `${box.id} bottom`);
  }
  assert.equal(seatBoxesOverlap(layout.opponents), false);
  assert.ok(layout.hero.top + layout.hero.height + 10 <= layout.actionBar.top);
  const hajun = layout.opponents[4];
  assert.ok(hajun.top >= layout.dealer.top + layout.dealer.height + 12);
  assert.ok(layout.banner.top + layout.banner.height <= layout.pot.top);
  assert.ok(layout.banner.top >= hajun.top + 40);
  assert.ok(layout.hero.top >= layout.board.top + 76 + 8);
  assert.ok(layout.pot.top >= layout.banner.top + layout.banner.height);
});

test('mobile 390x844 keeps all six seats and the action bar fully visible', () => {
  const layout = layoutRoyalMirage(390, 844, 5);
  assert.equal(layout.kind, 'mobile');
  const seats = [layout.dealer, layout.hero, ...layout.opponents];
  assert.equal(seats.length, 7);
  for (const box of [...seats, layout.board, layout.actionBar, layout.pot]) {
    assert.ok(box.left >= 4, `${box.id} left ${box.left}`);
    assert.ok(box.top >= 4, `${box.id} top ${box.top}`);
    assert.ok(box.left + box.width <= 386, `${box.id} right`);
    assert.ok(box.top + box.height <= 840, `${box.id} bottom`);
  }
  assert.equal(seatBoxesOverlap(layout.opponents), false);
  assert.ok(layout.hero.top + layout.hero.height <= layout.actionBar.top + 2);
  assert.ok(layout.board.top > layout.dealer.top);
});

test('hero hole cards keep separate stacking so the fan cannot flicker', () => {
  assert.notEqual(heroHoleZ(0), heroHoleZ(1));
  assert.ok(heroHoleZ(1) > heroHoleZ(0));
});
