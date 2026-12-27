export type RenderTier = 'high' | 'medium' | 'low';

export interface RenderQuality {
  tier: RenderTier;
  shadowMapSize: number;
  bloom: boolean;
  bloomStrength: number;
  grain: number;
  vignette: number;
  contactShadows: boolean;
  textureSize: number;
  anisotropy: number;
  toneMapping: 'agx';
  pixelRatioCap: number;
}

/** Drawing-buffer scale. Never drop below 1, and never exceed the quality cap. */
export function crispPixelRatio(devicePixelRatio: number, cap: number): number {
  const dpr = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  const ceiling = Math.min(2, Math.max(1, cap || 1));
  return Math.max(1, Math.min(dpr, ceiling));
}

export function pickRenderQuality(input: {
  width: number;
  height: number;
  deviceMemoryGb?: number;
}): RenderQuality {
  const shortSide = Math.min(input.width, input.height);
  const memory = input.deviceMemoryGb ?? 8;
  const portraitPhone = input.width <= 430 && input.height > input.width;
  const compact = shortSide <= 540 || input.width <= 920;
  if (portraitPhone || (compact && memory <= 3)) {
    return {
      tier: 'low',
      shadowMapSize: 512,
      bloom: true,
      bloomStrength: 0.028,
      grain: 0.035,
      vignette: 0.22,
      contactShadows: true,
      textureSize: 512,
      anisotropy: 4,
      toneMapping: 'agx',
      pixelRatioCap: 1.25,
    };
  }
  if (compact) {
    return {
      tier: 'medium',
      shadowMapSize: 768,
      bloom: true,
      bloomStrength: 0.032,
      grain: 0.03,
      vignette: 0.2,
      contactShadows: true,
      textureSize: 768,
      anisotropy: 8,
      toneMapping: 'agx',
      pixelRatioCap: 1.5,
    };
  }
  return {
    tier: 'high',
    shadowMapSize: 1024,
    bloom: true,
    bloomStrength: 0.034,
    grain: 0.028,
    vignette: 0.18,
    contactShadows: true,
    textureSize: 1024,
    anisotropy: 8,
    toneMapping: 'agx',
    pixelRatioCap: 1.75,
  };
}

/** Keep the drawing buffer at least as sharp as the CSS viewport. */
export function resolvePixelRatio(devicePixelRatio: number, cap: number): number {
  const dpr = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  const safeCap = Math.min(2, Math.max(1, cap));
  return Math.min(safeCap, Math.max(1, dpr));
}

/** Warm tungsten grade used to build the 3D LUT. */
export function tungstenLutSample(r: number, g: number, b: number): { r: number; g: number; b: number } {
  const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const warmR = Math.min(1, r * 1.06 + 0.025 * luma);
  const warmG = Math.min(1, g * 1.01 + 0.008 * luma);
  const warmB = Math.max(0, b * 0.9 - 0.01);
  const contrast = (v: number) => Math.min(1, Math.max(0, (v - 0.5) * 1.06 + 0.5));
  return { r: contrast(warmR), g: contrast(warmG), b: contrast(warmB) };
}
