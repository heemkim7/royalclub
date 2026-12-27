import assert from 'node:assert/strict';
import test from 'node:test';
import { layoutSeatCards, seatActionLabel, seatCardSize } from './seatCards.ts';

function assertNoOverlap(boxes: Array<{ id: string; left: number; top: number; width: number; height: number }>, width: number, height: number) {
  for (const box of boxes) {
    assert.ok(box.left >= 8, `${box.id} left ${box.left}`);
    assert.ok(box.top >= 8, `${box.id} top ${box.top}`);
    assert.ok(box.left + box.width <= width - 8, `${box.id} right`);
    assert.ok(box.top + box.height <= height - 8, `${box.id} bottom`);
  }
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i];
      const b = boxes[j];
      const hit = a.left < b.left + b.width && a.left + a.width > b.left && a.top < b.top + b.height && a.top + a.height > b.top;
      assert.equal(hit, false, `${a.id} overlaps ${b.id}`);
    }
  }
}

const anchors = [
  { id: 'dealer', x: 640, y: 150, dealer: true },
  { id: 'a', x: 180, y: 210 },
  { id: 'b', x: 430, y: 190 },
  { id: 'c', x: 850, y: 190 },
  { id: 'd', x: 1100, y: 210 },
];

test('desktop seat cards stay on the far arc without overlapping', () => {
  const boxes = layoutSeatCards(anchors, 1280, 720);
  assert.equal(boxes.length, 5);
  assertNoOverlap(boxes, 1280, 720);
  const dealer = boxes.find((box) => box.id === 'dealer');
  assert.ok(dealer);
  assert.ok(Math.abs(dealer!.left + dealer!.width / 2 - 640) < 24);
});

test('portrait seat cards use two clear rows', () => {
  const boxes = layoutSeatCards(
    [
      { id: 'dealer', x: 195, y: 180, dealer: true },
      { id: 'a', x: 40, y: 260 },
      { id: 'b', x: 120, y: 250 },
      { id: 'c', x: 270, y: 250 },
      { id: 'd', x: 350, y: 260 },
    ],
    390,
    844,
  );
  assertNoOverlap(boxes, 390, 844);
  const dealer = boxes.find((box) => box.id === 'dealer')!;
  const others = boxes.filter((box) => box.id !== 'dealer');
  assert.ok(others.every((box) => box.top >= dealer.top + dealer.height));
  assert.ok(seatCardSize(390, 844).width <= 90);
  assert.ok(seatCardSize(390, 844).height >= 120);
});

test('landscape phone seat cards stay inside the short frame', () => {
  const boxes = layoutSeatCards(
    [
      { id: 'dealer', x: 422, y: 70, dealer: true },
      { id: 'a', x: 70, y: 110 },
      { id: 'b', x: 250, y: 96 },
      { id: 'c', x: 590, y: 96 },
      { id: 'd', x: 770, y: 110 },
    ],
    844,
    390,
  );
  assertNoOverlap(boxes, 844, 390);
});

test('action pills use the table language', () => {
  assert.equal(seatActionLabel('CHECK'), '체크');
  assert.equal(seatActionLabel('CALL'), '콜');
  assert.equal(seatActionLabel('RAISE'), '레이즈');
  assert.equal(seatActionLabel('FOLD'), '폴드');
  assert.equal(seatActionLabel('ALL_IN'), '올인');
  assert.equal(seatActionLabel('CHECK', true), '승리!');
});
