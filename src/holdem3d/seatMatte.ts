/** Soft alpha from |clip − plate|, so only the changed person replaces the plate. */

export interface MatteState {
  prev: Float32Array | null;
}

export function differenceAlpha(
  clip: Uint8ClampedArray,
  plate: Uint8ClampedArray,
  width: number,
  height: number,
  state: MatteState,
  threshold = 22
): Uint8ClampedArray {
  const count = width * height;
  const raw = new Float32Array(count);
  for (let i = 0, p = 0; i < count; i++, p += 4) {
    const diff =
      (Math.abs(clip[p] - plate[p]) + Math.abs(clip[p + 1] - plate[p + 1]) + Math.abs(clip[p + 2] - plate[p + 2])) / 3;
    raw[i] = diff <= threshold ? 0 : Math.min(1, (diff - threshold) / 28);
  }

  const dilated = new Float32Array(count);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let peak = 0;
      for (let oy = -2; oy <= 2; oy++) {
        const yy = y + oy;
        if (yy < 0 || yy >= height) continue;
        for (let ox = -2; ox <= 2; ox++) {
          const xx = x + ox;
          if (xx < 0 || xx >= width) continue;
          peak = Math.max(peak, raw[yy * width + xx]);
        }
      }
      dilated[y * width + x] = peak;
    }
  }

  const blurred = new Float32Array(count);
  const radius = 3;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let sum = 0;
      let weight = 0;
      for (let oy = -radius; oy <= radius; oy++) {
        const yy = y + oy;
        if (yy < 0 || yy >= height) continue;
        for (let ox = -radius; ox <= radius; ox++) {
          const xx = x + ox;
          if (xx < 0 || xx >= width) continue;
          const w = 1 / (1 + ox * ox + oy * oy);
          sum += dilated[yy * width + xx] * w;
          weight += w;
        }
      }
      blurred[y * width + x] = weight ? sum / weight : 0;
    }
  }

  const out = new Uint8ClampedArray(clip.length);
  const prev = state.prev && state.prev.length === count ? state.prev : null;
  const next = new Float32Array(count);
  for (let i = 0, p = 0; i < count; i++, p += 4) {
    const smoothed = prev ? prev[i] * 0.55 + blurred[i] * 0.45 : blurred[i];
    next[i] = smoothed;
    const hardened = smoothed < 0.06 ? 0 : Math.min(1, (smoothed - 0.06) / 0.22);
    out[p] = clip[p];
    out[p + 1] = clip[p + 1];
    out[p + 2] = clip[p + 2];
    out[p + 3] = Math.round(hardened * 255);
  }
  state.prev = next;
  return out;
}
