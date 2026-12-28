import assert from 'node:assert/strict';
import test from 'node:test';
import {
  HUD_TAP_MIN_PX,
  HUD_TOAST_MS,
  idleHudCoverage,
  layoutNameplates,
  nameplateAboveHead,
  nameplatePlacement,
  nextRaiseDrawer,
  portraitRaiseDrawerBottomPx,
} from './hudLayout.ts';

test('idle mobile HUD stays under 20 percent of the screen', () => {
  assert.ok(idleHudCoverage(390, 844, false) < 0.2);
  assert.ok(idleHudCoverage(844, 390, false) < 0.2);
  assert.ok(idleHudCoverage(1280, 800, false) < 0.2);
});

test('my-turn actions stay in the corners and tap targets are at least 44 px', () => {
  assert.ok(HUD_TAP_MIN_PX >= 44);
  assert.ok(idleHudCoverage(390, 844, true) < 0.34);
  assert.ok(idleHudCoverage(844, 390, true) < 0.36);
});

test('nameplates sit beside the face and stay inside the viewport', () => {
  const portraitLeft = nameplatePlacement(70, 220, 390, 844, 'left');
  assert.ok(portraitLeft.left >= 8);
  assert.ok(portraitLeft.top < 280);
  assert.ok(portraitLeft.top + portraitLeft.height < 360);
  const portraitRight = nameplatePlacement(320, 220, 390, 844, 'right');
  assert.ok(portraitRight.left + portraitRight.width <= 382);
  assert.notEqual(Math.round(portraitLeft.left), Math.round(portraitRight.left));

  // Above the hair on a tall view. A short landscape has no gap beside an
  // inner head, so every plate parks in the side margin.
  const landscape = nameplatePlacement(157, 91, 844, 390, 'left', 120, 221);
  assert.equal(landscape.left, 8);
  assert.equal(landscape.top, 68);
  assert.ok(landscape.top + landscape.height <= 110, 'outer plate stays above the cheek');
  const jackLand = nameplatePlacement(688, 91, 844, 390, 'right');
  assert.equal(jackLand.left + jackLand.width, 836);
  assert.equal(jackLand.top, 68);
  assert.ok(jackLand.top + jackLand.height <= 110, 'right outer plate stays above the cheek');
  const doyun = nameplatePlacement(542, 106, 844, 390, 'right');
  assert.equal(doyun.top, 50);
  assert.equal(doyun.height, 18);
  assert.ok(doyun.top + doyun.height <= 68, '도윤 plate stays above the hair');
  assert.ok(Math.abs(doyun.left + doyun.width / 2 - 542) < 2);
  const seoyeon = nameplatePlacement(304, 102, 844, 390, 'left');
  assert.equal(seoyeon.top, 50);
  assert.equal(seoyeon.height, 18);
  assert.ok(seoyeon.top + seoyeon.height <= 68, '서연 plate stays above the hair');
  assert.ok(Math.abs(seoyeon.left + seoyeon.width / 2 - 304) < 2);
  const desktop = nameplatePlacement(150, 208, 1280, 800, 'left', 168, 448);
  assert.ok(desktop.top + desktop.height <= 208 - 48);
  assert.ok(Math.abs(desktop.left + desktop.width / 2 - 150) < 8);
  const right = nameplatePlacement(1132, 208, 1280, 800, 'right', 1112, 448);
  assert.ok(right.top + right.height <= 208 - 48);
  assert.ok(right.left + right.width <= 1272);
  // A hat brim sits well above the face center. Keep the plate over the head, not on the brim.
  const jack = nameplatePlacement(1132, 168, 1280, 720, 'right');
  assert.ok(Math.abs(jack.left + jack.width / 2 - 1132) < 12, `jack plate left ${jack.left}`);
  assert.ok(jack.top >= 56);
  assert.ok(jack.top + jack.height <= 168 - 24);
  const elena = nameplatePlacement(422, 228, 1280, 800, 'left', 430, 458);
  assert.ok(elena.top + elena.height <= 228 - 48);
});

test('portrait nameplates separate instead of covering each other', () => {
  const plates = layoutNameplates(
    [
      { id: 'minsu', x: 70, y: 250 },
      { id: 'seoyeon', x: 118, y: 246 },
      { id: 'doyun', x: 250, y: 246 },
      { id: 'jiwoo', x: 300, y: 250 },
    ],
    390,
    844,
  );
  for (let i = 0; i < plates.length; i++) {
    for (let j = i + 1; j < plates.length; j++) {
      const a = plates[i];
      const b = plates[j];
      const overlap = a.left < b.left + b.width && a.left + a.width > b.left && a.top < b.top + b.height && a.top + a.height > b.top;
      assert.equal(overlap, false, `${a.id} overlaps ${b.id}`);
    }
    assert.ok(plates[i].left >= 8);
    assert.ok(plates[i].left + plates[i].width <= 382);
    assert.ok(plates[i].top >= 108);
  }
});

test('3D nameplates sit above the projected head', () => {
  const plate = nameplateAboveHead(640, 220, 1280, 800);
  assert.ok(plate.top + plate.height <= 220 - 4);
  assert.ok(Math.abs(plate.left + plate.width / 2 - 640) < 2);
  const edge = nameplateAboveHead(20, 40, 390, 844);
  assert.ok(edge.left >= 8);
  assert.ok(edge.left + edge.width <= 382);
  assert.ok(edge.top >= 108, `portrait plate top ${edge.top} covers the status pill`);
  assert.ok(edge.height >= 28);
});

test('portrait nameplates stay readable and never overlap', () => {
  const plates = layoutNameplates(
    [
      { id: 'a', x: 70, y: 280 },
      { id: 'b', x: 150, y: 270 },
      { id: 'c', x: 240, y: 270 },
      { id: 'd', x: 320, y: 280 },
    ],
    390,
    844,
  );
  assert.equal(plates.length, 4);
  for (const plate of plates) {
    assert.ok(plate.width >= 68 && plate.width <= 78, `plate width ${plate.width}`);
    assert.ok(plate.height >= 28 && plate.height <= 34, `plate height ${plate.height}`);
    assert.ok(plate.left >= 8);
    assert.ok(plate.left + plate.width <= 382);
    assert.ok(plate.top >= 108);
  }
  for (let i = 0; i < plates.length; i++) {
    for (let j = i + 1; j < plates.length; j++) {
      const a = plates[i];
      const b = plates[j];
      const overlap = a.left < b.left + b.width && a.left + a.width > b.left && a.top < b.top + b.height && a.top + a.height > b.top;
      assert.equal(overlap, false, `${a.id} overlaps ${b.id}`);
    }
  }
});

test('portrait raise drawer clears the hero cards', () => {
  const viewH = 844;
  const cardTop = 618;
  const drawerBottom = viewH - 8 - portraitRaiseDrawerBottomPx(viewH);
  assert.ok(drawerBottom <= cardTop - 8, `drawer bottom ${drawerBottom} covers cards at ${cardTop}`);
});

test('raise drawer opens only from the raise control and closes after the turn', () => {
  assert.equal(nextRaiseDrawer(false, 'raise'), true);
  assert.equal(nextRaiseDrawer(true, 'confirm'), false);
  assert.equal(nextRaiseDrawer(true, 'cancel'), false);
  assert.equal(nextRaiseDrawer(true, 'turn-end'), false);
  assert.equal(nextRaiseDrawer(false, 'turn-end'), false);
  assert.ok(HUD_TOAST_MS >= 1800 && HUD_TOAST_MS <= 4000);
});
