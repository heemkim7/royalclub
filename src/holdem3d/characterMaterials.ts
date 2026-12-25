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

export function maxTextureLuma(source: Uint8ClampedArray): number {
  let max = 0;
  for (let i = 0; i < source.length; i += 4) {
    max = Math.max(max, pixelLuma(source[i], source[i + 1], source[i + 2]));
  }
  return max;
}

export interface CorneaSample {
  u: number;
  v: number;
  z: number;
  side: number;
}

export interface CorneaEye {
  u: number;
  v: number;
  radiusUv: number;
}

/** MakeHuman cornea shells share one UV island in the top-right of the eye map. */
export function isCorneaUv(u: number, v: number): boolean {
  return u >= 0.86 && v >= 0.86;
}

/**
 * Keep the authored iris and pupil disks, recolor the surrounding sclera ivory,
 * and stamp a cornea highlight. Eye maps upload with flipY=false, so canvas row
 * matches image row.
 */
export function restoreEyeTexture(
  source: Uint8ClampedArray,
  width: number,
  height: number
): Uint8ClampedArray {
  const data = new Uint8ClampedArray(source);
  // Authored MakeHuman irises are nearly black, so a large dark island is the
  // iris. A small dark island is only the pupil, with a lighter iris around it.
  const dark: Array<{ x: number; y: number }> = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (pixelLuma(source[i], source[i + 1], source[i + 2]) < 16) dark.push({ x, y });
    }
  }
  const disks: Array<{ cx: number; cy: number; irisR: number; pupilR: number }> = [];
  for (const side of [0, 1]) {
    const group = dark.filter((p) => (side === 0 ? p.x < width / 2 : p.x >= width / 2));
    if (group.length < 8) continue;
    const cx = group.reduce((sum, p) => sum + p.x, 0) / group.length;
    const cy = group.reduce((sum, p) => sum + p.y, 0) / group.length;
    const darkR = Math.max(3, group.reduce((max, p) => Math.max(max, Math.hypot(p.x - cx, p.y - cy)), 0));
    const irisDisk = darkR > width * 0.055;
    const irisR = irisDisk ? Math.min(width * 0.11, darkR) : Math.min(width * 0.11, darkR * 2.35);
    const pupilR = irisDisk ? Math.max(3, irisR * 0.4) : darkR;
    disks.push({ cx, cy, irisR, pupilR });
  }
  if (disks.length === 0) return data;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const disk = disks.find((item) => Math.hypot(x - item.cx, y - item.cy) <= item.irisR);
      if (!disk) {
        setPixel(data, width, x, y, 236, 228, 216);
        continue;
      }
      const d = Math.hypot(x - disk.cx, y - disk.cy);
      if (d <= disk.pupilR) {
        setPixel(data, width, x, y, 12, 9, 8);
        continue;
      }
      // Lift the authored iris so the ring reads separately from the pupil,
      // and keep a floor so a near-black iris still shows colour at table distance.
      const i = (y * width + x) * 4;
      const rim = d > disk.irisR * 0.86 ? 0.72 : 1;
      setPixel(
        data,
        width,
        x,
        y,
        Math.min(176, Math.round((Math.max(source[i], 36) * 1.2 + 52) * rim)),
        Math.min(128, Math.round((Math.max(source[i + 1], 22) * 1.1 + 28) * rim)),
        Math.min(92, Math.round((Math.max(source[i + 2], 14) * 1.0 + 16) * rim))
      );
    }
  }
  for (const disk of disks) {
    const hx = Math.round(disk.cx - disk.pupilR * 0.55);
    const hy = Math.round(disk.cy - disk.pupilR * 0.55);
    const hr = Math.max(1, Math.round(disk.pupilR * 0.28));
    for (let y = hy - hr; y <= hy + hr; y++) {
      for (let x = hx - hr; x <= hx + hr; x++) {
        if (Math.hypot(x - hx, y - hy) <= hr) setPixel(data, width, x, y, 255, 255, 255);
      }
    }
  }
  return data;
}

/** Average the forward cornea cap. MakeHuman maps both eyes onto one UV island. */
export function corneaUvFromCap(samples: CorneaSample[], capDepthM = 0.002): CorneaEye[] {
  const eyes: CorneaEye[] = [];
  for (const side of [-1, 1]) {
    const group = samples.filter((sample) => (side < 0 ? sample.side < 0 : sample.side >= 0));
    if (group.length < 3) continue;
    const maxZ = Math.max(...group.map((sample) => sample.z));
    const cap = group.filter((sample) => sample.z >= maxZ - capDepthM);
    if (cap.length < 3) continue;
    const u = cap.reduce((sum, sample) => sum + sample.u, 0) / cap.length;
    const v = cap.reduce((sum, sample) => sum + sample.v, 0) / cap.length;
    const radiusUv = Math.max(
      0.012,
      Math.min(
        0.024,
        cap.reduce((sum, sample) => sum + Math.hypot(sample.u - u, sample.v - v), 0) / cap.length + 0.004
      )
    );
    eyes.push({ u, v, radiusUv });
  }
  return eyes;
}

function setPixel(
  data: Uint8ClampedArray,
  width: number,
  x: number,
  y: number,
  r: number,
  g: number,
  b: number
): void {
  if (x < 0 || y < 0 || x >= width) return;
  const i = (y * width + x) * 4;
  if (i < 0 || i + 3 >= data.length) return;
  data[i] = r;
  data[i + 1] = g;
  data[i + 2] = b;
  data[i + 3] = 255;
}

/**
 * Paint ivory sclera plus an iris/pupil/highlight on each cornea UV.
 * Eye maps upload with flipY=false, so glTF v lands on canvas row v.
 */
export function paintCorneaEyes(
  source: Uint8ClampedArray,
  width: number,
  height: number,
  eyes: CorneaEye[]
): Uint8ClampedArray {
  const data = new Uint8ClampedArray(source.length);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = 236;
    data[i + 1] = 228;
    data[i + 2] = 216;
    data[i + 3] = 255;
  }
  for (const eye of eyes) {
    const cx = eye.u * (width - 1);
    const cy = eye.v * (height - 1);
    const irisR = Math.max(4, eye.radiusUv * width * 0.78);
    const pupilR = irisR * 0.38;
    const minX = Math.max(0, Math.floor(cx - irisR - 1));
    const maxX = Math.min(width - 1, Math.ceil(cx + irisR + 1));
    const minY = Math.max(0, Math.floor(cy - irisR - 1));
    const maxY = Math.min(height - 1, Math.ceil(cy + irisR + 1));
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const d = Math.hypot(x - cx, y - cy);
        if (d > irisR) continue;
        if (d <= pupilR) {
          setPixel(data, width, x, y, 16, 12, 10);
        } else {
          const t = (d - pupilR) / Math.max(1e-6, irisR - pupilR);
          setPixel(
            data,
            width,
            x,
            y,
            Math.round(92 - t * 28),
            Math.round(58 - t * 18),
            Math.round(36 - t * 10)
          );
        }
      }
    }
    const hx = Math.round(cx - pupilR * 0.45);
    const hy = Math.round(cy - pupilR * 0.45);
    const hr = Math.max(1, Math.round(pupilR * 0.32));
    for (let y = hy - hr; y <= hy + hr; y++) {
      for (let x = hx - hr; x <= hx + hr; x++) {
        if (Math.hypot(x - hx, y - hy) <= hr) setPixel(data, width, x, y, 255, 255, 255);
      }
    }
  }
  return data;
}
