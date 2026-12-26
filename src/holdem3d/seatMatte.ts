/** Soft alpha from |clip − plate|, so only the changed person replaces the plate. */

export interface MatteState {
  prev: Float32Array | null;
  clip?: string;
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
  solidifyPersonAlpha(out, width, height);
  return out;
}

/**
 * A still dealer matches the plate, so |clip − plate| thins the body and the
 * plate shows through as a second face. Close the silhouette and keep every
 * interior pixel fully opaque. If the clip matches the plate everywhere, the
 * mask stays empty and the plate person remains the one on screen.
 */
export function solidifyPersonAlpha(alpha: Uint8ClampedArray, width: number, height: number): void {
  const count = width * height;
  const mask = new Uint8Array(count);
  let marked = 0;
  for (let i = 0; i < count; i++) {
    if (alpha[i * 4 + 3] > 18) {
      mask[i] = 1;
      marked += 1;
    }
  }
  if (marked < 8) return;

  const closed = new Uint8Array(count);
  const radius = 3;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let hit = 0;
      for (let oy = -radius; oy <= radius && !hit; oy++) {
        const yy = y + oy;
        if (yy < 0 || yy >= height) continue;
        for (let ox = -radius; ox <= radius; ox++) {
          const xx = x + ox;
          if (xx < 0 || xx >= width) continue;
          if (mask[yy * width + xx]) {
            hit = 1;
            break;
          }
        }
      }
      closed[y * width + x] = hit;
    }
  }

  const background = new Uint8Array(count);
  const stack: number[] = [];
  const push = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const i = y * width + x;
    if (background[i] || closed[i]) return;
    background[i] = 1;
    stack.push(i);
  };
  for (let x = 0; x < width; x++) {
    push(x, 0);
    push(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    push(0, y);
    push(width - 1, y);
  }
  while (stack.length) {
    const i = stack.pop()!;
    const x = i % width;
    const y = (i - x) / width;
    push(x - 1, y);
    push(x + 1, y);
    push(x, y - 1);
    push(x, y + 1);
  }

  for (let i = 0; i < count; i++) {
    if (!background[i]) alpha[i * 4 + 3] = 255;
  }
}

/**
 * The burn clip paints a card on the felt before the fingers arrive.
 * Drop those pale card pixels so the 3D card can appear at the fingertip.
 */
export function suppressBurnCard(
  alpha: Uint8ClampedArray,
  clip: Uint8ClampedArray,
  width: number,
  height: number
): void {
  const y0 = Math.floor(height * 0.72);
  const y1 = Math.min(height, Math.floor(height * 0.88));
  const x0 = Math.floor(width * 0.36);
  const x1 = Math.min(width, Math.floor(width * 0.66));
  const hide = new Uint8Array(width * height);
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const p = (y * width + x) * 4;
      const r = clip[p];
      const g = clip[p + 1];
      const b = clip[p + 2];
      const cardLike = r > 150 && g > 120 && b > 110 && g - b < 22 && r - g > 18;
      if (cardLike) hide[y * width + x] = 1;
    }
  }
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      let covered = false;
      for (let oy = -2; oy <= 2 && !covered; oy++) {
        const yy = y + oy;
        if (yy < 0 || yy >= height) continue;
        for (let ox = -2; ox <= 2; ox++) {
          const xx = x + ox;
          if (xx < 0 || xx >= width) continue;
          if (hide[yy * width + xx]) {
            covered = true;
            break;
          }
        }
      }
      if (covered) alpha[(y * width + x) * 4 + 3] = 0;
    }
  }
}
