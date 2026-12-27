import assert from 'node:assert/strict';
import test from 'node:test';
import { pickRenderQuality, resolvePixelRatio, tungstenLutSample } from './renderQuality.ts';

test('desktop uses the high tier and phones drop cost without dropping the grade', () => {
  const desktop = pickRenderQuality({ width: 1280, height: 800, deviceMemoryGb: 8 });
  const phone = pickRenderQuality({ width: 390, height: 844, deviceMemoryGb: 4 });
  const landscape = pickRenderQuality({ width: 844, height: 390, deviceMemoryGb: 4 });
  assert.equal(desktop.tier, 'high');
  assert.equal(phone.tier, 'low');
  assert.equal(landscape.tier, 'medium');
  assert.ok(desktop.shadowMapSize > phone.shadowMapSize);
  assert.equal(desktop.toneMapping, 'agx');
  assert.equal(phone.toneMapping, 'agx');
  assert.ok(phone.bloom && desktop.bloom);
  assert.ok(phone.grain > 0 && phone.grain < 0.08);
  assert.ok(desktop.contactShadows && phone.contactShadows);
});

test('renderer pixel ratio never drops below 1 and stays capped on HiDPI', () => {
  assert.equal(resolvePixelRatio(1, 1.75), 1);
  assert.equal(resolvePixelRatio(2, 1.75), 1.75);
  assert.equal(resolvePixelRatio(3, 2), 2);
  assert.equal(resolvePixelRatio(0.42, 0.42), 1);
  assert.ok(resolvePixelRatio(1, 0.42) >= 1);
  const desktop = pickRenderQuality({ width: 1920, height: 1080, deviceMemoryGb: 8 });
  assert.ok(desktop.pixelRatioCap >= 1.5 && desktop.pixelRatioCap <= 2);
});

test('tungsten grade warms highlights and keeps midtones readable', () => {
  const mid = tungstenLutSample(0.5, 0.5, 0.5);
  assert.ok(mid.r > mid.b);
  assert.ok(mid.r > 0.42 && mid.r < 0.62);
  const white = tungstenLutSample(1, 1, 1);
  assert.ok(white.r >= white.g && white.g >= white.b);
  const black = tungstenLutSample(0, 0, 0);
  assert.ok(black.r < 0.04 && black.b < 0.04);
});
