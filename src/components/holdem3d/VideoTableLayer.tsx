import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { ActionQueue } from '../../holdem3d/actionQueue';
import { finishReplacedClip } from '../../holdem3d/replacedClip';
import {
  DEALER_ACTION_RATE,
  DEALER_IDLE_BOX,
  DEALER_RELEASES,
  dealerBoxForVideo,
  dealerFrameReady,
  HANDS_BOX,
  PLATE_HEIGHT,
  PLATE_SRC,
  PLATE_SRC_FALLBACK,
  PLATE_WIDTH,
  SEAT_MASKS,
  isDealerAction,
  isLoopClip,
  normalizeSeatClip,
  seatClipUrl,
  seatIdleMatteUrl,
  seatIdForVisual,
  type PlateBox,
  type SeatVideoId,
} from '../../holdem3d/plateCalibration';
import { fitPlate, plateBoxForSeatElement, plateSourceRect } from '../../holdem3d/plateLayout';
import { msUntilRelease, releaseDue } from '../../holdem3d/releaseClock';
import {
  FELT_LOGO_PLATE,
  FELT_LOGO_SOURCE,
  FELT_LOGO_FLIP_Y,
  FELT_PRINT_MULTIPLY,
  feltPrintAlpha,
} from '../../holdem3d/feltLogo';
import { differenceAlpha, forceMappedSilhouette, suppressBurnCard, type MatteState } from '../../holdem3d/seatMatte';
import { punchRailUnderHeroCards } from '../../holdem3d/handsMatte';
import { extendPlateFooter } from '../../holdem3d/plateFooter';
import { heroCardPlateQuad } from '../../holdem3d/tableLayout';
import { pickIdleVariant, pickTell } from '../../holdem3d/tellPicker';
import type { VideoBus } from '../../holdem3d/videoBus';

interface VideoTableLayerProps {
  bus: VideoBus;
  friendRoom: boolean;
  facingBet: boolean;
  active: boolean;
  slice?: 'backdrop' | 'hands';
}

function fillPlateFooter(img: HTMLImageElement): void {
  if (img.dataset.footerFilled === 'true' || img.naturalWidth === 0) return;
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;
  ctx.drawImage(img, 0, 0);
  const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
  img.dataset.footerFilled = 'true';
  if (!extendPlateFooter(frame.data, canvas.width, canvas.height)) return;
  ctx.putImageData(frame, 0, 0);
  img.src = canvas.toDataURL('image/png');
}

function boxStyle(box: PlateBox, fit: ReturnType<typeof fitPlate>): React.CSSProperties {
  const feather = (box.feather <= 0 ? 0 : Math.max(box.feather, box.w > 300 && box.h > 400 ? 28 : box.feather)) * fit.scale;
  return {
    position: 'absolute',
    left: `${fit.left + box.x * fit.scale}px`,
    top: `${fit.top + box.y * fit.scale}px`,
    width: `${box.w * fit.scale}px`,
    height: `${box.h * fit.scale}px`,
    maxWidth: 'none',
    maxHeight: 'none',
    objectFit: 'fill',
    pointerEvents: 'none',
    WebkitMaskImage:
      feather > 0
        ? `linear-gradient(to right, transparent, #000 ${feather}px, #000 calc(100% - ${feather}px), transparent), linear-gradient(to bottom, transparent, #000 ${feather}px, #000 calc(100% - ${feather}px), transparent)`
        : undefined,
    WebkitMaskComposite: feather > 0 ? 'source-in' : undefined,
    maskImage:
      feather > 0
        ? `linear-gradient(to right, transparent, #000 ${feather}px, #000 calc(100% - ${feather}px), transparent), linear-gradient(to bottom, transparent, #000 ${feather}px, #000 calc(100% - ${feather}px), transparent)`
        : undefined,
    maskComposite: feather > 0 ? 'intersect' : undefined,
  };
}

function prefersAlphaWebm(): boolean {
  if (typeof document === 'undefined') return true;
  const video = document.createElement('video');
  return video.canPlayType('video/webm; codecs="vp9"') !== '';
}

export const VideoTableLayer: React.FC<VideoTableLayerProps> = ({
  bus,
  friendRoom,
  facingBet,
  active,
  slice = 'backdrop',
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const fitRef = useRef(fitPlate(1280, 720));
  const queueRef = useRef(new ActionQueue());
  const seatVideoRef = useRef<Partial<Record<SeatVideoId, HTMLVideoElement>>>({});
  const seatCanvasRef = useRef<Partial<Record<SeatVideoId, HTMLCanvasElement>>>({});
  const plateImageRef = useRef<HTMLImageElement | null>(null);
  const logoCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const matteStateRef = useRef<Partial<Record<SeatVideoId, MatteState>>>({});
  const stillMatteRef = useRef<Partial<Record<SeatVideoId, HTMLImageElement>>>({});
  const handsVideoRef = useRef<HTMLVideoElement | null>(null);
  const handsCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const handsRgbRef = useRef<HTMLVideoElement | null>(null);
  const handsAlphaRef = useRef<HTMLVideoElement | null>(null);
  const releasedRef = useRef<string>('');
  const releaseGenRef = useRef(0);
  const dealerBoxRef = useRef<PlateBox>(DEALER_IDLE_BOX);
  const facingBetRef = useRef(facingBet);
  const friendRoomRef = useRef(friendRoom);
  facingBetRef.current = facingBet;
  friendRoomRef.current = friendRoom;

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const applyFit = () => {
      const fit = fitPlate(window.innerWidth, window.innerHeight);
      fitRef.current = fit;
      root.querySelectorAll<HTMLElement>('[data-plate-box]').forEach((el) => {
        const raw = el.dataset.plateBox;
        if (!raw) return;
        const box = plateBoxForSeatElement(
          el.getAttribute('data-seat-video'),
          el.getAttribute('data-seat-matte'),
          JSON.parse(raw) as PlateBox,
          dealerBoxRef.current
        );
        const matte = Boolean(el.getAttribute('data-seat-matte'));
        Object.assign(el.style, boxStyle(matte ? { ...box, feather: 0 } : box, fit));
      });
      const plate = root.querySelector<HTMLElement>('[data-plate-image]');
      if (plate) {
        plate.style.left = `${fit.left}px`;
        plate.style.top = `${fit.top}px`;
        plate.style.width = `${fit.width}px`;
        plate.style.height = `${fit.height}px`;
      }
      const logo = root.querySelector<HTMLElement>('[data-felt-logo]');
      if (logo) {
        Object.assign(logo.style, boxStyle({ ...FELT_LOGO_PLATE, feather: 0 }, fit));
        logo.style.mixBlendMode = 'multiply';
      }
    };
    applyFit();
    window.addEventListener('resize', applyFit);
    window.addEventListener('holdem3d-plate-pan', applyFit);
    return () => {
      window.removeEventListener('resize', applyFit);
      window.removeEventListener('holdem3d-plate-pan', applyFit);
    };
  }, []);

  // Label updates re-render this layer every frame. Reapply mask boxes so a
  // dealer action does not snap back to the idle crop.
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const fit = fitPlate(window.innerWidth, window.innerHeight);
    fitRef.current = fit;
    root.querySelectorAll<HTMLElement>('[data-plate-box]').forEach((el) => {
      const raw = el.dataset.plateBox;
      if (!raw) return;
      const box = plateBoxForSeatElement(
        el.getAttribute('data-seat-video'),
        el.getAttribute('data-seat-matte'),
        JSON.parse(raw) as PlateBox,
        dealerBoxRef.current
      );
      const matte = Boolean(el.getAttribute('data-seat-matte'));
      Object.assign(el.style, boxStyle(matte ? { ...box, feather: 0 } : box, fit));
    });
    const logo = root.querySelector<HTMLElement>('[data-felt-logo]');
    if (logo) logo.style.mixBlendMode = 'multiply';
  });

  useEffect(() => {
    if (!active || slice !== 'backdrop') return;
    const canvas = logoCanvasRef.current;
    const plate = plateImageRef.current;
    if (!canvas || !plate) return;
    let cancelled = false;
    const albedo = new Image();
    albedo.src = '/3d/textures/felt_albedo.webp';
    const paint = () => {
      if (cancelled || !plate.complete || plate.naturalWidth === 0 || !albedo.complete || albedo.naturalWidth === 0) return;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      const ink = document.createElement('canvas');
      ink.width = canvas.width;
      ink.height = canvas.height;
      const inkCtx = ink.getContext('2d', { willReadFrequently: true });
      if (!inkCtx) return;
      inkCtx.save();
      if (FELT_LOGO_FLIP_Y) {
        inkCtx.translate(0, ink.height);
        inkCtx.scale(1, -1);
      }
      inkCtx.drawImage(
        albedo,
        FELT_LOGO_SOURCE.x,
        FELT_LOGO_SOURCE.y,
        FELT_LOGO_SOURCE.w,
        FELT_LOGO_SOURCE.h,
        0,
        0,
        ink.width,
        ink.height
      );
      inkCtx.restore();
      const inkPx = inkCtx.getImageData(0, 0, ink.width, ink.height);
      const printPx = ctx.createImageData(canvas.width, canvas.height);
      for (let i = 0; i < inkPx.data.length; i += 4) {
        const alpha = feltPrintAlpha(inkPx.data[i], inkPx.data[i + 1], inkPx.data[i + 2]);
        printPx.data[i] = FELT_PRINT_MULTIPLY[0];
        printPx.data[i + 1] = FELT_PRINT_MULTIPLY[1];
        printPx.data[i + 2] = FELT_PRINT_MULTIPLY[2];
        printPx.data[i + 3] = alpha;
      }
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.putImageData(printPx, 0, 0);
      canvas.dataset.logoReady = 'true';
    };
    plate.addEventListener('load', paint);
    albedo.addEventListener('load', paint);
    paint();
    return () => {
      cancelled = true;
      plate.removeEventListener('load', paint);
      albedo.removeEventListener('load', paint);
    };
  }, [active, slice]);

  useEffect(() => {
    if (!active || slice !== 'backdrop') return;
    const qa = window as unknown as { __holdem3dQa?: { play?: (seat: number, clip: string) => void } };
    qa.__holdem3dQa ??= {};
    qa.__holdem3dQa.play = (seat, clip) => bus.play(seat, clip);
    for (const mask of SEAT_MASKS) {
      if (stillMatteRef.current[mask.id]?.complete) continue;
      const image = new Image();
      image.src = seatIdleMatteUrl(mask.id);
      stillMatteRef.current[mask.id] = image;
    }
    const queue = queueRef.current;
    let tellTimer = 0;
    let handsMode: 'idle' | 'peek' | 'chip_push' = 'idle';

    const playVideo = (video: HTMLVideoElement, src: string, loop: boolean) => {
      if (video.dataset.src !== src) {
        video.src = src;
        video.dataset.src = src;
      }
      video.loop = loop;
      video.muted = true;
      video.playsInline = true;
      void video.play().catch(() => undefined);
    };

    const returnIdle = (seatId: SeatVideoId) => {
      const video = seatVideoRef.current[seatId];
      if (!video) return;
      const variant = pickIdleVariant();
      playVideo(video, seatClipUrl(seatId, 'idle', variant), true);
      video.playbackRate = 1;
      video.dataset.clip = 'idle';
    };

    const startSeatClip = (seat: number, clip: string, variant?: 'v1' | 'v2') => {
      const normalized = normalizeSeatClip(clip);
      if (seat === 0) {
        handsMode = normalized === 'peek' || normalized === 'chip_push' ? normalized : 'idle';
        playHands(handsMode);
        return;
      }
      const seatId = seatIdForVisual(seat);
      if (!seatId) return;
      const video = seatVideoRef.current[seatId];
      if (!video) return;
      if (seat > 0) {
        // Opponent reactions play on their own seat immediately. Waiting for the
        // dealer left checks, folds, and showdown clips unseen.
        if (isLoopClip(normalized)) {
          if (queue.seatClip(seat)) return;
          playVideo(video, seatClipUrl(seatId, normalized, variant ?? pickIdleVariant()), true);
          video.dataset.clip = normalized;
          return;
        }
        if (!isLoopClip(video.dataset.clip || 'idle')) video.pause();
        const started = queue.request(seat, normalized);
        if (!started) return;
        playQueued(seat, normalized);
        return;
      }
      if (isLoopClip(normalized) && !queue.current) {
        playVideo(video, seatClipUrl(seatId, normalized, variant ?? pickIdleVariant()), true);
        video.dataset.clip = normalized;
        return;
      }
      const previous = queue.current;
      if (previous?.seat === seat) finishReplacedClip(queue, seat, previous.clip, normalized);
      const started = queue.request(seat, normalized);
      if (!started || started.seat !== seat || started.clip !== normalized) return;
      playQueued(seat, normalized);
    };

    const playQueued = (seat: number, normalized: string) => {
      const seatId = seatIdForVisual(seat);
      if (!seatId) return;
      const video = seatVideoRef.current[seatId];
      if (!video) return;
      releasedRef.current = '';
      releaseGenRef.current += 1;
      video.dataset.releaseGen = String(releaseGenRef.current);
      video.dataset.armed = normalized;
      video.currentTime = 0;
      playVideo(video, seatClipUrl(seatId, normalized, 'v1'), false);
      // Practice streets advance faster than a 3s pitch. Keep release on the
      // measured frame, but play the dealer clip quickly enough to finish the deal.
      video.playbackRate = seatId === 'dealer' && isDealerAction(normalized) ? DEALER_ACTION_RATE : 1;
      video.dataset.clip = normalized;
      if (seatId === 'dealer' && DEALER_RELEASES[normalized]) scheduleRelease(video, normalized);
      const qa = window as unknown as { __holdem3dClips?: string[] };
      qa.__holdem3dClips ??= [];
      qa.__holdem3dClips.push(`${seatId}:${normalized}`);
    };

    const playHands = (mode: 'idle' | 'peek' | 'chip_push') => {
      const loop = mode === 'idle';
      const webm = handsVideoRef.current;
      if (webm && prefersAlphaWebm()) {
        playVideo(webm, `/3d/hands/pov_hands_${mode}.webm`, loop);
        webm.dataset.clip = mode;
        const qa = window as unknown as { __holdem3dClips?: string[] };
        qa.__holdem3dClips ??= [];
        qa.__holdem3dClips.push(`hands:${mode}`);
        return;
      }
      const rgb = handsRgbRef.current;
      const alpha = handsAlphaRef.current;
      if (!rgb || !alpha) return;
      playVideo(rgb, `/3d/hands/pov_hands_${mode}_rgb.mp4`, loop);
      playVideo(alpha, `/3d/hands/pov_hands_${mode}_alpha.mp4`, loop);
      rgb.dataset.clip = mode;
    };

    const unsub = bus.subscribe((request) => startSeatClip(request.seat, request.clip, request.variant));

    const checkRelease = () => {
      const video = seatVideoRef.current.dealer;
      if (!video) return;
      const clip = video.dataset.clip || '';
      const release = DEALER_RELEASES[clip];
      if (!release) return;
      // Arm at clip start. Waiting to observe currentTime < 0.25 missed the first
      // pitch whenever the matte loop began after that window, and the card then
      // spawned on the fallback after the dealer had already finished.
      const gen = video.dataset.releaseGen || '';
      if (releaseDue(video.currentTime, release.releaseTime) && releasedRef.current !== gen) {
        releasedRef.current = gen;
        const qa = window as unknown as {
          __holdem3dQa?: { spawns: unknown[]; release?: { clip: string; t: number }; holdFlight?: boolean };
        };
        qa.__holdem3dQa ??= { spawns: [] };
        qa.__holdem3dQa.spawns ??= [];
        const proof = new URLSearchParams(window.location.search).get('qaRelease') === '1';
        if (proof) {
          // Freeze the flight before the card exists, then snap the dealer frame.
          qa.__holdem3dQa.holdFlight = true;
          video.pause();
          if (Math.abs(video.currentTime - release.releaseTime) > 0.02) {
            video.currentTime = release.releaseTime;
          }
        }
        qa.__holdem3dQa.release = { clip, t: video.currentTime };
        bus.notifyRelease(clip);
      }
    };

    let releaseTimer = 0;
    let releaseRaf = 0;
    const scheduleRelease = (video: HTMLVideoElement, clip: string) => {
      const release = DEALER_RELEASES[clip];
      if (!release) return;
      window.clearTimeout(releaseTimer);
      cancelAnimationFrame(releaseRaf);
      const arm = () => {
        if (video.currentTime > 0.25) {
          video.addEventListener('seeked', arm, { once: true });
          return;
        }
        const wait = msUntilRelease(video.currentTime, release.releaseTime, video.playbackRate);
        releaseTimer = window.setTimeout(() => checkRelease(), Math.max(0, wait - 8));
        const poll = () => {
          checkRelease();
          if (releasedRef.current !== (video.dataset.releaseGen || '') && video.dataset.clip === clip) {
            releaseRaf = requestAnimationFrame(poll);
          }
        };
        releaseRaf = requestAnimationFrame(poll);
      };
      if (video.readyState >= 2) arm();
      else video.addEventListener('loadeddata', arm, { once: true });
    };

    const onEnded = (seat: number, seatId: SeatVideoId | 'hands', video: HTMLVideoElement) => {
      const clip = video.dataset.clip || '';
      if (seatId === 'hands') {
        if (clip !== 'idle') {
          bus.notifyEnded(clip);
          playHands('idle');
        }
        return;
      }
      if (isLoopClip(clip)) return;
      if (seatId === 'dealer' && DEALER_RELEASES[clip]) {
        const gen = video.dataset.releaseGen || '';
        if (releasedRef.current !== gen) {
          releasedRef.current = gen;
          bus.notifyRelease(clip);
        }
      }
      bus.notifyEnded(clip);
      queue.finish(seat, clip);
      returnIdle(seatId);
    };

    const cleanups: Array<() => void> = [];
    for (const mask of SEAT_MASKS) {
      const video = seatVideoRef.current[mask.id];
      if (!video) continue;
      returnIdle(mask.id);
      const endedHandler = () => onEnded(mask.visualIndex, mask.id, video);
      video.addEventListener('ended', endedHandler);
      cleanups.push(() => {
        video.removeEventListener('ended', endedHandler);
      });
      if (mask.id === 'dealer') {
        const onTime = () => checkRelease();
        video.addEventListener('timeupdate', onTime);
        cleanups.push(() => video.removeEventListener('timeupdate', onTime));
        const anyVideo = video as HTMLVideoElement & {
          requestVideoFrameCallback?: (cb: () => void) => number;
          cancelVideoFrameCallback?: (id: number) => void;
        };
        if (anyVideo.requestVideoFrameCallback) {
          let frameId = 0;
          const onFrame = () => {
            checkRelease();
            frameId = anyVideo.requestVideoFrameCallback!(onFrame);
          };
          frameId = anyVideo.requestVideoFrameCallback(onFrame);
          cleanups.push(() => anyVideo.cancelVideoFrameCallback?.(frameId));
        }
      }
    }
    playHands('idle');
    const hands = handsVideoRef.current;
    if (hands) {
      const ended = () => onEnded(0, 'hands', hands);
      hands.addEventListener('ended', ended);
      cleanups.push(() => hands.removeEventListener('ended', ended));
    }

    const tellSeats = () => {
      const dealerClip = seatVideoRef.current.dealer?.dataset.clip || 'idle';
      const dealerBusy = !isLoopClip(dealerClip);
      return [1, 2, 3, 4].filter((seat) => {
        // The wide dealer action box covers Elena and Minsu. A tell there would
        // composite over the pitch, and a queued tell would delay the next deal.
        if (dealerBusy && (seat === 2 || seat === 3)) return false;
        if (queue.seatClip(seat)) return false;
        const seatId = seatIdForVisual(seat);
        const clip = seatId ? seatVideoRef.current[seatId]?.dataset.clip || 'idle' : 'idle';
        return isLoopClip(clip);
      });
    };

    const playTell = (seat: number, clip: string) => {
      const seatId = seatIdForVisual(seat);
      if (!seatId) return;
      const video = seatVideoRef.current[seatId];
      if (!video) return;
      const normalized = normalizeSeatClip(clip);
      if (isLoopClip(normalized)) {
        playVideo(video, seatClipUrl(seatId, normalized, pickIdleVariant()), true);
        video.dataset.clip = normalized;
        return;
      }
      video.currentTime = 0;
      playVideo(video, seatClipUrl(seatId, normalized, 'v1'), false);
      video.playbackRate = 1;
      video.dataset.clip = normalized;
      const qa = window as unknown as { __holdem3dClips?: string[] };
      qa.__holdem3dClips ??= [];
      qa.__holdem3dClips.push(`${seatId}:${normalized}`);
    };

    const scheduleTell = (delay = 1600 + Math.random() * 900) => {
      tellTimer = window.setTimeout(() => {
        const open = tellSeats();
        if (open.length === 0) {
          scheduleTell(420);
          return;
        }
        const seat = open[Math.floor(Math.random() * open.length)];
        const clip = pickTell({ friendRoom: friendRoomRef.current, facingBet: facingBetRef.current });
        playTell(seat, clip);
        // A second seat can glance while the first tell is still playing.
        const other = open.filter((item) => item !== seat);
        if (other.length > 0 && Math.random() < 0.55) {
          const second = other[Math.floor(Math.random() * other.length)];
          playTell(second, pickTell({ friendRoom: friendRoomRef.current, facingBet: facingBetRef.current }));
        }
        scheduleTell();
      }, delay);
    };
    scheduleTell();

    let raf = 0;
    const drawMattes = () => {
      checkRelease();
      const plate = plateImageRef.current;
      const fit = fitRef.current;
      if (plate?.complete && plate.naturalWidth > 0) {
        for (const mask of SEAT_MASKS) {
          const video = seatVideoRef.current[mask.id];
          const canvas = seatCanvasRef.current[mask.id];
          if (!video || !canvas || video.readyState < 2) continue;
          const clipName = video.dataset.clip || 'idle';
          // Idle video is 196px wide and action video is 360px. Hold the last
          // drawn frame until the new clip reports its own width, then hard-cut.
          // Drawing the old pose into the new crop, or fading the two heads,
          // leaves a rectangular edge and a second face.
          if (mask.id === 'dealer') {
            if (!dealerFrameReady(clipName, video.videoWidth, video.readyState)) continue;
            const nextBox = dealerBoxForVideo(clipName, video.videoWidth, dealerBoxRef.current);
            if (!nextBox) continue;
            if (dealerBoxRef.current.w !== nextBox.w || dealerBoxRef.current.x !== nextBox.x) {
              const held = matteStateRef.current.dealer;
              if (held) held.prev = null;
            }
            dealerBoxRef.current = nextBox;
          }
          const box = mask.id === 'dealer' ? dealerBoxRef.current : mask;
          const cssW = Math.max(2, Math.round(box.w * fit.scale));
          const cssH = Math.max(2, Math.round(box.h * fit.scale));
          if (canvas.width !== cssW || canvas.height !== cssH) {
            canvas.width = cssW;
            canvas.height = cssH;
          }
          Object.assign(canvas.style, boxStyle({ ...box, feather: 0 }, fit));
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) continue;
          const w = Math.max(2, Math.round(box.w * 0.5));
          const h = Math.max(2, Math.round(box.h * 0.5));
          const work = document.createElement('canvas');
          work.width = w;
          work.height = h;
          const workCtx = work.getContext('2d', { willReadFrequently: true });
          if (!workCtx) continue;
          workCtx.drawImage(video, 0, 0, w, h);
          const clip = workCtx.getImageData(0, 0, w, h);
          const source = plateSourceRect(box, plate.naturalWidth, plate.naturalHeight);
          workCtx.drawImage(plate, source.sx, source.sy, source.sw, source.sh, 0, 0, w, h);
          const platePx = workCtx.getImageData(0, 0, w, h);
          const state = matteStateRef.current[mask.id] ?? { prev: null };
          matteStateRef.current[mask.id] = state;
          const clipChanged = state.clip !== clipName;
          if (clipChanged) {
            state.prev = null;
            state.clip = clipName;
          }
          const idleBox = mask.id === 'dealer' ? DEALER_IDLE_BOX : mask;
          const still = stillMatteRef.current[mask.id];
          const stillReady = Boolean(still?.complete && still.naturalWidth > 0);
          const idleBoxLive = box.x === idleBox.x && box.y === idleBox.y && box.w === idleBox.w && box.h === idleBox.h;
          // A still person matches the plate, so |clip − plate| drops the body
          // and the plate shows through as a second face. The idle silhouette
          // keeps that person fully opaque.
          if (stillReady && idleBoxLive && isLoopClip(clipName)) {
            ctx.clearRect(0, 0, cssW, cssH);
            ctx.drawImage(video, 0, 0, cssW, cssH);
            ctx.globalCompositeOperation = 'destination-in';
            ctx.drawImage(still!, 0, 0, cssW, cssH);
            ctx.globalCompositeOperation = 'source-over';
            continue;
          }
          // Dealer heads jump between the deal pose and the idle pose. A temporal
          // alpha blend keeps both faces visible for several frames.
          const temporal = mask.id !== 'dealer' && !clipChanged;
          const matted = differenceAlpha(clip.data, platePx.data, w, h, state, 14, temporal);
          if (stillReady && still) {
            const maskCanvas = document.createElement('canvas');
            maskCanvas.width = still.naturalWidth;
            maskCanvas.height = still.naturalHeight;
            const maskCtx = maskCanvas.getContext('2d', { willReadFrequently: true });
            if (maskCtx) {
              maskCtx.drawImage(still, 0, 0);
              const maskPx = maskCtx.getImageData(0, 0, maskCanvas.width, maskCanvas.height).data;
              if (idleBoxLive) {
                const scaled = document.createElement('canvas');
                scaled.width = w;
                scaled.height = h;
                const scaledCtx = scaled.getContext('2d', { willReadFrequently: true });
                if (scaledCtx) {
                  scaledCtx.drawImage(still, 0, 0, w, h);
                  const scaledPx = scaledCtx.getImageData(0, 0, w, h).data;
                  for (let i = 0; i < matted.length; i += 4) {
                    if (scaledPx[i + 3] > 200) matted[i + 3] = 255;
                  }
                }
              } else if (mask.id === 'dealer') {
                // push_pot uses the wide action crop. Map the idle silhouette
                // into that crop so the vest stays opaque over the plate.
                forceMappedSilhouette(matted, w, h, box, DEALER_IDLE_BOX, maskPx, maskCanvas.width, maskCanvas.height);
              }
            }
          }
          if (mask.id === 'dealer' && video.dataset.clip === 'burn') {
            suppressBurnCard(matted, clip.data, w, h);
          }
          const alphaCanvas = document.createElement('canvas');
          alphaCanvas.width = w;
          alphaCanvas.height = h;
          const alphaCtx = alphaCanvas.getContext('2d');
          if (!alphaCtx) continue;
          const alphaPixels = new Uint8ClampedArray(matted.length);
          for (let i = 0; i < matted.length; i += 4) {
            alphaPixels[i] = 255;
            alphaPixels[i + 1] = 255;
            alphaPixels[i + 2] = 255;
            alphaPixels[i + 3] = matted[i + 3];
          }
          alphaCtx.putImageData(new ImageData(alphaPixels, w, h), 0, 0);
          ctx.clearRect(0, 0, cssW, cssH);
          ctx.drawImage(video, 0, 0, cssW, cssH);
          ctx.globalCompositeOperation = 'destination-in';
          ctx.drawImage(alphaCanvas, 0, 0, cssW, cssH);
          ctx.globalCompositeOperation = 'source-over';
        }
      }
      raf = requestAnimationFrame(drawMattes);
    };
    raf = requestAnimationFrame(drawMattes);

    return () => {
      unsub();
      window.clearTimeout(tellTimer);
      window.clearTimeout(releaseTimer);
      cancelAnimationFrame(releaseRaf);
      cancelAnimationFrame(raf);
      cleanups.forEach((fn) => fn());
      // The matte loop owns raf; hand drawing is unused on the backdrop slice.
    };
  }, [active, bus, slice]);

  useEffect(() => {
    if (!active || slice !== 'hands') return;
    const playHands = (mode: 'idle' | 'peek' | 'chip_push') => {
      const loop = mode === 'idle';
      const webm = handsVideoRef.current;
      const assign = (video: HTMLVideoElement, src: string) => {
        if (video.dataset.src !== src) {
          video.src = src;
          video.dataset.src = src;
        }
        video.loop = loop;
        video.muted = true;
        video.playsInline = true;
        void video.play().catch(() => undefined);
      };
      if (webm && prefersAlphaWebm()) {
        assign(webm, `/3d/hands/pov_hands_${mode}.webm`);
        webm.dataset.clip = mode;
        const qa = window as unknown as { __holdem3dClips?: string[] };
        qa.__holdem3dClips ??= [];
        qa.__holdem3dClips.push(`hands:${mode}`);
        return;
      }
      const rgb = handsRgbRef.current;
      const alpha = handsAlphaRef.current;
      if (!rgb || !alpha) return;
      assign(rgb, `/3d/hands/pov_hands_${mode}_rgb.mp4`);
      assign(alpha, `/3d/hands/pov_hands_${mode}_alpha.mp4`);
      rgb.dataset.clip = mode;
    };
    playHands('idle');
    const unsub = bus.subscribe((request) => {
      if (request.seat !== 0) return;
      const clip = normalizeSeatClip(request.clip);
      playHands(clip === 'peek' || clip === 'chip_push' ? clip : 'idle');
    });
    const hands = handsVideoRef.current;
    const onEnded = () => {
      if ((hands?.dataset.clip || 'idle') !== 'idle') playHands('idle');
    };
    hands?.addEventListener('ended', onEnded);
    let raf = 0;
    const drawHands = () => {
      const canvas = handsCanvasRef.current;
      const webm = handsVideoRef.current;
      const rgb = handsRgbRef.current;
      const alpha = handsAlphaRef.current;
      const ctx = canvas?.getContext('2d', { willReadFrequently: true });
      if (canvas && ctx) {
        const useWebm = Boolean(webm && prefersAlphaWebm() && webm.readyState >= 2);
        const usePair = Boolean(rgb && alpha && rgb.readyState >= 2 && alpha.readyState >= 2);
        if (useWebm || usePair) {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          if (useWebm && webm) ctx.drawImage(webm, 0, 0, canvas.width, canvas.height);
          else if (rgb) ctx.drawImage(rgb, 0, 0, canvas.width, canvas.height);
          const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
          if (!useWebm && alpha) {
            const maskCanvas = document.createElement('canvas');
            maskCanvas.width = canvas.width;
            maskCanvas.height = canvas.height;
            const maskCtx = maskCanvas.getContext('2d');
            if (maskCtx) {
              maskCtx.drawImage(alpha, 0, 0, canvas.width, canvas.height);
              const mask = maskCtx.getImageData(0, 0, canvas.width, canvas.height);
              for (let i = 0; i < frame.data.length; i += 4) frame.data[i + 3] = mask.data[i];
            }
          }
          const clip = (useWebm ? webm?.dataset.clip : rgb?.dataset.clip) || 'idle';
          if (clip === 'idle') {
            const quads = ([0, 1] as const).map((index) =>
              heroCardPlateQuad(index).map((point) => ({ x: point.x, y: point.y - HANDS_BOX.y }))
            );
            // Rail top is plate y 572. Clear the rail under the near edge, and
            // keep the left index so it still rests on that edge.
            punchRailUnderHeroCards(frame.data, canvas.width, canvas.height, quads, 572 - HANDS_BOX.y, {
              x0: 546,
              y0: 550 - HANDS_BOX.y,
              x1: 580,
              y1: 578 - HANDS_BOX.y,
            });
          }
          ctx.putImageData(frame, 0, 0);
        }
      }
      raf = requestAnimationFrame(drawHands);
    };
    raf = requestAnimationFrame(drawHands);
    return () => {
      unsub();
      hands?.removeEventListener('ended', onEnded);
      cancelAnimationFrame(raf);
    };
  }, [active, bus, slice]);

  const fit = fitPlate(
    typeof window === 'undefined' ? PLATE_WIDTH : window.innerWidth,
    typeof window === 'undefined' ? PLATE_HEIGHT : window.innerHeight
  );

  if (slice === 'hands') {
    return (
      <div ref={rootRef} className="pointer-events-none absolute inset-0 z-[4]" data-hands-layer="true">
        <video
          ref={handsVideoRef}
          data-hands-video="webm"
          data-plate-box={JSON.stringify(HANDS_BOX)}
          muted
          playsInline
          preload="auto"
          style={{ ...boxStyle(HANDS_BOX, fit), zIndex: 4, maxWidth: 'none', maxHeight: 'none', opacity: 0 }}
        />
        <video ref={handsRgbRef} data-hands-video="rgb" className="hidden" muted playsInline preload="auto" />
        <video ref={handsAlphaRef} className="hidden" muted playsInline preload="auto" />
        <canvas
          ref={handsCanvasRef}
          width={HANDS_BOX.w}
          height={HANDS_BOX.h}
          data-plate-box={JSON.stringify(HANDS_BOX)}
          style={{ ...boxStyle(HANDS_BOX, fit), zIndex: 4, display: 'block' }}
        />
      </div>
    );
  }

  return (
    <div ref={rootRef} className="pointer-events-none absolute inset-0 z-[1] overflow-hidden" data-video-table="true">
      <img
        data-plate-image="true"
        src={PLATE_SRC}
        alt=""
        ref={(node) => {
          if (node?.complete) fillPlateFooter(node);
        }}
        onLoad={(event) => {
          fillPlateFooter(event.currentTarget);
        }}
        onError={(event) => {
          event.currentTarget.src = PLATE_SRC_FALLBACK;
        }}
        className="absolute"
        style={{ left: fit.left, top: fit.top, width: fit.width, height: fit.height, maxWidth: 'none', maxHeight: 'none' }}
      />
      <canvas
        ref={logoCanvasRef}
        data-felt-logo="true"
        data-plate-box={JSON.stringify({ ...FELT_LOGO_PLATE, feather: 0 })}
        width={FELT_LOGO_PLATE.w}
        height={FELT_LOGO_PLATE.h}
        style={{ ...boxStyle({ ...FELT_LOGO_PLATE, feather: 0 }, fit), mixBlendMode: 'multiply' }}
      />
      <img
        ref={(node) => {
          plateImageRef.current = node;
        }}
        src={PLATE_SRC}
        alt=""
        className="hidden"
      />
      {SEAT_MASKS.map((mask) => (
        <video
          key={mask.id}
          ref={(node) => {
            if (node) seatVideoRef.current[mask.id] = node;
          }}
          data-seat-video={mask.id}
          muted
          playsInline
          preload="auto"
          className="hidden"
        />
      ))}
      {SEAT_MASKS.map((mask) => (
        <canvas
          key={`${mask.id}-matte`}
          ref={(node) => {
            if (node) seatCanvasRef.current[mask.id] = node;
          }}
          data-seat-matte={mask.id}
          data-plate-box={JSON.stringify(mask.id === 'dealer' ? DEALER_IDLE_BOX : mask)}
          style={boxStyle({ ...(mask.id === 'dealer' ? DEALER_IDLE_BOX : mask), feather: 0 }, fit)}
        />
      ))}
    </div>
  );
};
