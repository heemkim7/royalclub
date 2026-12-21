import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyVoicePanFromSfxPan,
  clampVolume01,
  computeSampleRms,
  DEFAULT_AUDIO_VOLUMES,
  loudnessCompensationGain,
  parseAudioVolumes,
  percentToVolume,
  screenXToVoicePan,
  serializeAudioVolumes,
  volumeToPercent,
} from './audioMix.ts';

test('clampVolume01 keeps slider values inside 0..1', () => {
  assert.equal(clampVolume01(-0.4), 0);
  assert.equal(clampVolume01(0), 0);
  assert.equal(clampVolume01(0.42), 0.42);
  assert.equal(clampVolume01(1), 1);
  assert.equal(clampVolume01(1.8), 1);
  assert.equal(clampVolume01(Number.NaN), DEFAULT_AUDIO_VOLUMES.master);
});

test('percent and volume convert cleanly for the 0-100 slider', () => {
  assert.equal(percentToVolume(0), 0);
  assert.equal(percentToVolume(50), 0.5);
  assert.equal(percentToVolume(100), 1);
  assert.equal(percentToVolume(140), 1);
  assert.equal(volumeToPercent(0.92), 92);
  assert.equal(volumeToPercent(0), 0);
  assert.equal(volumeToPercent(1), 100);
});

test('parseAudioVolumes restores persisted channels and fills missing defaults', () => {
  const parsed = parseAudioVolumes(JSON.stringify({ master: 0.4, voice: 0.7 }));
  assert.equal(parsed.master, 0.4);
  assert.equal(parsed.voice, 0.7);
  assert.equal(parsed.sfx, DEFAULT_AUDIO_VOLUMES.sfx);
  assert.equal(parsed.lounge, DEFAULT_AUDIO_VOLUMES.lounge);

  const fallback = parseAudioVolumes('not-json');
  assert.deepEqual(fallback, DEFAULT_AUDIO_VOLUMES);

  const roundTrip = parseAudioVolumes(serializeAudioVolumes({ master: 0.3, voice: 0.8, sfx: 0.5, lounge: 0.2 }));
  assert.deepEqual(roundTrip, { master: 0.3, voice: 0.8, sfx: 0.5, lounge: 0.2 });
});

test('computeSampleRms and loudnessCompensationGain even out quiet and loud clips', () => {
  const quiet = new Float32Array(64).fill(0.04);
  const loud = new Float32Array(64).fill(0.22);
  const quietRms = computeSampleRms(quiet);
  const loudRms = computeSampleRms(loud);
  assert.ok(quietRms < loudRms);

  const quietGain = loudnessCompensationGain(quietRms);
  const loudGain = loudnessCompensationGain(loudRms);
  assert.ok(quietGain > 1);
  assert.ok(loudGain < 1);
  assert.ok(quietGain <= 1.45);
  assert.ok(loudGain >= 0.55);

  const matchedQuiet = quietRms * quietGain;
  const matchedLoud = loudRms * loudGain;
  assert.ok(Math.abs(matchedQuiet - 0.11) < Math.abs(quietRms - 0.11));
  assert.ok(Math.abs(matchedLoud - 0.11) < Math.abs(loudRms - 0.11));
});

test('dealer voice pan stays gentle so seat position does not swing loudness', () => {
  assert.equal(screenXToVoicePan(50), 0);
  assert.ok(Math.abs(screenXToVoicePan(0)) <= 0.12);
  assert.ok(Math.abs(screenXToVoicePan(100)) <= 0.12);
  assert.ok(screenXToVoicePan(14) < 0);
  assert.ok(screenXToVoicePan(86) > 0);

  assert.equal(applyVoicePanFromSfxPan(0), 0);
  assert.ok(Math.abs(applyVoicePanFromSfxPan(-0.75)) <= 0.12);
  assert.ok(Math.abs(applyVoicePanFromSfxPan(0.75)) <= 0.12);
});
