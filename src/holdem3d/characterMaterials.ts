export function pixelLuma(r: number, g: number, b: number): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function browAlphaFromLuma(luma: number): number {
  if (luma <= 5) return 0;
  if (luma >= 22) return 255;
  return Math.round(((luma - 5) / 17) * 255);
}

export function shouldHideLashTexture(maxLuma: number): boolean {
  return maxLuma < 12;
}

export interface EyeRestoreResult {
  data: Uint8ClampedArray;
  pupils: Array<{ x: number; y: number }>;
}

function findPupilCenters(data: Uint8ClampedArray, width: number, height: number): Array<{ x: number; y: number }> {
  const halves: Array<{ x: number; y: number; n: number }> = [
    { x: 0, y: 0, n: 0 },
    { x: 0, y: 0, n: 0 },
  ];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (data[i] + data[i + 1] + data[i + 2] > 28) continue;
      const half = x < width / 2 ? 0 : 1;
      halves[half].x += x;
      halves[half].y += y;
      halves[half].n += 1;
    }
  }
  return halves
    .filter((h) => h.n > 40)
    .map((h) => ({ x: h.x / h.n, y: h.y / h.n }));
}

export function restoreEyeTexturePixels(
  source: Uint8ClampedArray,
  width: number,
  height: number
): EyeRestoreResult {
  const data = new Uint8ClampedArray(source);
  const pupils = findPupilCenters(source, width, height);
  const minDim = Math.min(width, height);
  const pupilR = Math.max(3, Math.round(minDim * 0.034));
  const irisR = Math.max(pupilR + 4, Math.round(minDim * 0.105));
  const shade = 216;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      let nearest = Infinity;
      for (const pupil of pupils) {
        nearest = Math.min(nearest, Math.hypot(x - pupil.x, y - pupil.y));
      }
      // Keep the eyeball fully opaque. Transparent sclera reads as a black socket.
      data[i + 3] = 255;
      if (pupils.length > 0 && nearest <= pupilR) {
        data[i] = 18;
        data[i + 1] = 12;
        data[i + 2] = 10;
      } else if (pupils.length > 0 && nearest <= irisR) {
        data[i] = Math.min(255, Math.round(source[i] * 1.35 + 18));
        data[i + 1] = Math.min(255, Math.round(source[i + 1] * 1.2 + 10));
        data[i + 2] = Math.min(255, Math.round(source[i + 2] * 1.05 + 6));
      } else {
        data[i] = shade;
        data[i + 1] = shade - 5;
        data[i + 2] = shade - 12;
      }
    }
  }
  return { data, pupils };
}

export function applyBrowAlpha(source: Uint8ClampedArray): Uint8ClampedArray {
  const data = new Uint8ClampedArray(source);
  for (let i = 0; i < data.length; i += 4) {
    const luma = pixelLuma(data[i], data[i + 1], data[i + 2]);
    const alpha = browAlphaFromLuma(luma);
    data[i] = Math.min(255, Math.round(data[i] * 2.4 + 18));
    data[i + 1] = Math.min(255, Math.round(data[i + 1] * 2.2 + 12));
    data[i + 2] = Math.min(255, Math.round(data[i + 2] * 2.0 + 8));
    data[i + 3] = alpha;
  }
  return data;
}

export interface EyeUvSample {
  u: number;
  v: number;
  distanceM: number;
}

/** Size the iris from the cornea UV scale so sclera stays visible around it. */
export function eyeIrisRadiusUv(
  hitU: number,
  hitV: number,
  samples: EyeUvSample[],
  irisRadiusM = 0.0056
): number {
  const local = samples.filter(
    (sample) =>
      sample.distanceM > 0.0015 &&
      sample.distanceM < 0.008 &&
      Math.hypot(sample.u - hitU, sample.v - hitV) < 0.08
  );
  if (local.length < 6) return 0.014;
  const uvPerM =
    local.reduce((sum, sample) => sum + Math.hypot(sample.u - hitU, sample.v - hitV) / sample.distanceM, 0) /
    local.length;
  const radius = irisRadiusM * uvPerM;
  return Math.max(0.008, Math.min(0.02, radius));
}

export function maxTextureLuma(source: Uint8ClampedArray): number {
  let max = 0;
  for (let i = 0; i < source.length; i += 4) {
    max = Math.max(max, pixelLuma(source[i], source[i + 1], source[i + 2]));
  }
  return max;
}
