export type IntroPlaybackKind = 'video' | 'still-push' | 'still-hold';

export interface IntroPlaybackPlan {
  kind: IntroPlaybackKind;
  src: string;
  pushMs: number;
}

export const INTRO_VIDEO_SRC = '/3d/video/intro.mp4';
export const INTRO_VIDEO_MOBILE_SRC = '/3d/video/intro_mobile.mp4';
export const INTRO_POSTER_SRC = '/3d/video/intro_poster.webp';
export const INTRO_LAST_SRC = '/3d/video/intro_last.webp';
export const INTRO_STILL_SRC = '/3d/stills/floor_join_table3_1080p.webp';

export function pickIntroVideoSrc(mobile: boolean): string {
  return mobile ? INTRO_VIDEO_MOBILE_SRC : INTRO_VIDEO_SRC;
}

export type Holdem3DStage = 'intro' | 'floor' | 'loading' | 'sitting' | 'playing';

/** The intro crossfade must not pull the player back to the floor after they already joined. */
export function stageAfterIntroFade(current: Holdem3DStage): Holdem3DStage {
  return current === 'intro' || current === 'floor' ? 'floor' : current;
}

export function resolveIntroPlayback(params: {
  videoAvailable: boolean;
  reducedMotion: boolean;
  mobile?: boolean;
}): IntroPlaybackPlan {
  if (params.videoAvailable) {
    return { kind: 'video', src: pickIntroVideoSrc(Boolean(params.mobile)), pushMs: 0 };
  }
  if (params.reducedMotion) {
    return { kind: 'still-hold', src: INTRO_STILL_SRC, pushMs: 0 };
  }
  return { kind: 'still-push', src: INTRO_STILL_SRC, pushMs: 3200 };
}
