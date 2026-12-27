export const HOLDEM3D_PRELOAD_URLS = [
  '/3d/textures/card_atlas_52.png',
  '/3d/textures/card_back_art.webp',
  '/3d/textures/felt_albedo.webp',
  '/3d/textures/felt_bump.webp',
  '/3d/textures/felt_baked_lightmap.webp',
  '/3d/textures/casino_backdrop_warm.webp',
  '/3d/glb/casino_env.glb',
  '/3d/glb/props.glb',
  '/3d/glb/cast/sophia.glb',
  '/3d/glb/cast/marcus.glb',
  '/3d/glb/cast/elena.glb',
  '/3d/glb/cast/minsu.glb',
  '/3d/glb/cast/jack.glb',
] as const;

let preloadPromise: Promise<void> | null = null;

export function preloadHoldem3DAssets(
  onProgress?: (ratio: number, label: string) => void
): Promise<void> {
  if (preloadPromise) return preloadPromise;
  preloadPromise = (async () => {
    let done = 0;
    const urls = [...HOLDEM3D_PRELOAD_URLS];
    const total = urls.length;
    await Promise.all(
      urls.map(async (url) => {
        try {
          await fetch(url, { cache: 'force-cache' });
        } catch {
          // World loader will retry and surface the failure.
        }
        done += 1;
        onProgress?.(done / total, url.split('/').pop() || url);
      })
    );
  })();
  return preloadPromise;
}
