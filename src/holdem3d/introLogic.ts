export type IntroPlaybackKind = 'video' | 'still-push' | 'still-hold';

export interface IntroPlaybackPlan {
  kind: IntroPlaybackKind;
  src: string;
  pushMs: number;
}

export const INTRO_VIDEO_SRC = '/3d/video/intro.mp4';
export const INTRO_STILL_SRC = '/3d/stills/floor_join_table3_1080p.webp';

export function resolveIntroPlayback(params: {
  videoAvailable: boolean;
  reducedMotion: boolean;
}): IntroPlaybackPlan {
  if (params.videoAvailable) {
    return { kind: 'video', src: INTRO_VIDEO_SRC, pushMs: 0 };
  }
  if (params.reducedMotion) {
    return { kind: 'still-hold', src: INTRO_STILL_SRC, pushMs: 0 };
  }
  return { kind: 'still-push', src: INTRO_STILL_SRC, pushMs: 3200 };
}
