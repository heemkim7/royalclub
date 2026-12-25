import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { ActionQueue } from '../../holdem3d/actionQueue';
import {
  DEALER_ACTION_BOX,
  DEALER_IDLE_BOX,
  DEALER_RELEASES,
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
  seatIdForVisual,
  type PlateBox,
  type SeatVideoId,
} from '../../holdem3d/plateCalibration';
import { fitPlate } from '../../holdem3d/plateLayout';
import { differenceAlpha, type MatteState } from '../../holdem3d/seatMatte';
import { pickIdleVariant, pickTell } from '../../holdem3d/tellPicker';
import type { VideoBus } from '../../holdem3d/videoBus';

interface VideoTableLayerProps {
  bus: VideoBus;
  friendRoom: boolean;
  facingBet: boolean;
  active: boolean;
  slice?: 'backdrop' | 'hands';
}

function boxStyle(box: PlateBox, fit: ReturnType<typeof fitPlate>): React.CSSProperties {
  const feather = Math.max(box.feather, box.w > 300 && box.h > 400 ? 28 : box.feather) * fit.scale;
  return {
    position: 'absolute',
    left: `${fit.left + box.x * fit.scale}px`,
    top: `${fit.top + box.y * fit.scale}px`,
    width: `${box.w * fit.scale}px`,
    height: `${box.h * fit.scale}px`,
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
  const matteStateRef = useRef<Partial<Record<SeatVideoId, MatteState>>>({});
  const handsVideoRef = useRef<HTMLVideoElement | null>(null);
  const handsCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const handsRgbRef = useRef<HTMLVideoElement | null>(null);
  const handsAlphaRef = useRef<HTMLVideoElement | null>(null);
  const releasedRef = useRef<string>('');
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
        const box = JSON.parse(raw) as PlateBox;
        Object.assign(el.style, boxStyle(box, fit));
      });
      const plate = root.querySelector<HTMLElement>('[data-plate-image]');
      if (plate) {
        plate.style.left = `${fit.left}px`;
        plate.style.top = `${fit.top}px`;
        plate.style.width = `${fit.width}px`;
        plate.style.height = `${fit.height}px`;
      }
    };
    applyFit();
    window.addEventListener('resize', applyFit);
    return () => window.removeEventListener('resize', applyFit);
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
      const box = el.getAttribute('data-seat-video') === 'dealer' ? dealerBoxRef.current : (JSON.parse(raw) as PlateBox);
      Object.assign(el.style, boxStyle(box, fit));
    });
  });

  useEffect(() => {
    if (!active || slice !== 'backdrop') return;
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
      video.dataset.clip = 'idle';
      if (seatId === 'dealer') {
        dealerBoxRef.current = DEALER_IDLE_BOX;
        Object.assign(video.style, boxStyle(DEALER_IDLE_BOX, fitRef.current));
      }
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
      if (isLoopClip(normalized) && !queue.current) {
        playVideo(video, seatClipUrl(seatId, normalized, variant ?? pickIdleVariant()), true);
        video.dataset.clip = normalized;
        return;
      }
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
      if (seatId === 'dealer' && isDealerAction(normalized)) {
        dealerBoxRef.current = DEALER_ACTION_BOX;
        Object.assign(video.style, boxStyle(DEALER_ACTION_BOX, fitRef.current));
      }
      playVideo(video, seatClipUrl(seatId, normalized, 'v1'), false);
      video.dataset.clip = normalized;
    };

    const playHands = (mode: 'idle' | 'peek' | 'chip_push') => {
      const loop = mode === 'idle';
      const webm = handsVideoRef.current;
      if (webm && prefersAlphaWebm()) {
        playVideo(webm, `/3d/hands/pov_hands_${mode}.webm`, loop);
        webm.dataset.clip = mode;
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
      if (video.currentTime + 0.01 >= release.releaseTime && releasedRef.current !== clip) {
        releasedRef.current = clip;
        bus.notifyRelease(clip);
      }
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
      bus.notifyEnded(clip);
      const next = queue.finish(seat, clip);
      returnIdle(seatId);
      if (next) playQueued(next.seat, next.clip);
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
    }
    playHands('idle');
    const hands = handsVideoRef.current;
    if (hands) {
      const ended = () => onEnded(0, 'hands', hands);
      hands.addEventListener('ended', ended);
      cleanups.push(() => hands.removeEventListener('ended', ended));
    }

    const scheduleTell = () => {
      tellTimer = window.setTimeout(() => {
        const dealerClip = seatVideoRef.current.dealer?.dataset.clip || 'idle';
        if (!queue.current && isLoopClip(dealerClip)) {
          const seats = [1, 2, 3, 4];
          const seat = seats[Math.floor(Math.random() * seats.length)];
          const clip = pickTell({ friendRoom: friendRoomRef.current, facingBet: facingBetRef.current });
          if (!isLoopClip(clip)) startSeatClip(seat, clip);
          else startSeatClip(seat, clip);
        }
        scheduleTell();
      }, 2200 + Math.random() * 1200);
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
          workCtx.drawImage(plate, box.x, box.y, box.w, box.h, 0, 0, w, h);
          const platePx = workCtx.getImageData(0, 0, w, h);
          const state = matteStateRef.current[mask.id] ?? { prev: null };
          matteStateRef.current[mask.id] = state;
          const matted = differenceAlpha(clip.data, platePx.data, w, h, state, 14);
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
        return;
      }
      const rgb = handsRgbRef.current;
      const alpha = handsAlphaRef.current;
      if (!rgb || !alpha) return;
      assign(rgb, `/3d/hands/pov_hands_${mode}_rgb.mp4`);
      assign(alpha, `/3d/hands/pov_hands_${mode}_alpha.mp4`);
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
      const rgb = handsRgbRef.current;
      const alpha = handsAlphaRef.current;
      if (canvas && rgb && alpha && !prefersAlphaWebm() && rgb.readyState >= 2 && alpha.readyState >= 2) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(rgb, 0, 0, canvas.width, canvas.height);
          const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const maskCanvas = document.createElement('canvas');
          maskCanvas.width = canvas.width;
          maskCanvas.height = canvas.height;
          const maskCtx = maskCanvas.getContext('2d');
          if (maskCtx) {
            maskCtx.drawImage(alpha, 0, 0, canvas.width, canvas.height);
            const mask = maskCtx.getImageData(0, 0, canvas.width, canvas.height);
            for (let i = 0; i < frame.data.length; i += 4) frame.data[i + 3] = mask.data[i];
            ctx.putImageData(frame, 0, 0);
          }
        }
      }
      raf = requestAnimationFrame(drawHands);
    };
    if (!prefersAlphaWebm()) raf = requestAnimationFrame(drawHands);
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
          style={{ ...boxStyle(HANDS_BOX, fit), zIndex: 4 }}
        />
        <video ref={handsRgbRef} className="hidden" muted playsInline preload="auto" />
        <video ref={handsAlphaRef} className="hidden" muted playsInline preload="auto" />
        <canvas
          ref={handsCanvasRef}
          width={HANDS_BOX.w}
          height={HANDS_BOX.h}
          data-plate-box={JSON.stringify(HANDS_BOX)}
          style={{ ...boxStyle(HANDS_BOX, fit), zIndex: 4, display: prefersAlphaWebm() ? 'none' : 'block' }}
        />
      </div>
    );
  }

  return (
    <div ref={rootRef} className="pointer-events-none absolute inset-0 z-[1] overflow-hidden bg-black" data-video-table="true">
      <img
        data-plate-image="true"
        src={PLATE_SRC}
        alt=""
        onError={(event) => {
          event.currentTarget.src = PLATE_SRC_FALLBACK;
        }}
        className="absolute"
        style={{ left: fit.left, top: fit.top, width: fit.width, height: fit.height }}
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
          style={boxStyle(mask.id === 'dealer' ? DEALER_IDLE_BOX : { ...mask, feather: 0 }, fit)}
        />
      ))}
    </div>
  );
};
