/**
 * The seated plate ends in a black band. Portrait cover-crop shows that band
 * wherever the hands matte fades out, which reads as a letterbox strip.
 * Copy the last lit rail row down through the band. Plate coordinates stay put.
 */
export function extendPlateFooter(data: Uint8ClampedArray, width: number, height: number): boolean {
  if (width < 1 || height < 2) return false;
  let sourceY = -1;
  for (let y = height - 1; y >= 0; y--) {
    if (!rowIsBlack(data, width, y)) {
      sourceY = y;
      break;
    }
  }
  if (sourceY < 0 || sourceY === height - 1) return false;
  for (let y = sourceY + 1; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const src = (sourceY * width + x) * 4;
      const dst = (y * width + x) * 4;
      data[dst] = data[src];
      data[dst + 1] = data[src + 1];
      data[dst + 2] = data[src + 2];
      data[dst + 3] = 255;
    }
  }
  return true;
}

function rowIsBlack(data: Uint8ClampedArray, width: number, y: number): boolean {
  let lit = 0;
  const step = Math.max(1, Math.floor(width / 240));
  let samples = 0;
  for (let x = 0; x < width; x += step) {
    const i = (y * width + x) * 4;
    samples += 1;
    if (data[i] > 18 || data[i + 1] > 18 || data[i + 2] > 18) lit += 1;
  }
  return lit <= samples * 0.08;
}
