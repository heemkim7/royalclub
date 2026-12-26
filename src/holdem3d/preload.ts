export const HOLDEM3D_PRELOAD_URLS = [
  '/3d/textures/card_atlas_52.png',
  '/3d/textures/card_back_art.webp',
  '/3d/plate/seated_plate.webp',
  '/3d/stills/floor_join_table3_1080p.webp',
  '/3d/video/intro_poster.webp',
  '/3d/video/intro_last.webp',
  '/3d/glb/props.glb',
  '/3d/seats/dealer/dealer_idle_v1.mp4',
  '/3d/seats/seat_1_marcus/idle_v1.mp4',
  '/3d/seats/seat_2_elena/idle_v1.mp4',
  '/3d/seats/seat_3_minsu/idle_v1.mp4',
  '/3d/seats/seat_4_jack/idle_v1.mp4',
  '/3d/hands/pov_hands_idle.webm',
] as const;

function introPreloadUrl(): string {
  if (typeof window === 'undefined') return '/3d/video/intro.mp4';
  const mobile = window.matchMedia('(max-width: 820px), (max-height: 500px)').matches;
  return mobile ? '/3d/video/intro_mobile.mp4' : '/3d/video/intro.mp4';
}

let preloadPromise: Promise<void> | null = null;

export function preloadHoldem3DAssets(
  onProgress?: (ratio: number, label: string) => void
): Promise<void> {
  if (preloadPromise) return preloadPromise;
  preloadPromise = (async () => {
    let done = 0;
    const urls = [...HOLDEM3D_PRELOAD_URLS, introPreloadUrl()];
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
