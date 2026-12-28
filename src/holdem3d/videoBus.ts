export interface VideoPlayRequest {
  seat: number;
  clip: string;
  variant?: 'v1' | 'v2';
}

type Listener = (request: VideoPlayRequest) => void;
type ReleaseListener = (clip: string) => void;

/** Bridges the Three.js table to the DOM video seats. */
export class VideoBus {
  private listeners = new Set<Listener>();
  private releaseListeners = new Set<ReleaseListener>();
  private endedListeners = new Set<ReleaseListener>();

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  onRelease(listener: ReleaseListener): () => void {
    this.releaseListeners.add(listener);
    return () => this.releaseListeners.delete(listener);
  }

  onEnded(listener: ReleaseListener): () => void {
    this.endedListeners.add(listener);
    return () => this.endedListeners.delete(listener);
  }

  play(seat: number, clip: string, variant?: 'v1' | 'v2'): void {
    const request = { seat, clip, variant };
    for (const listener of this.listeners) listener(request);
  }

  notifyRelease(clip: string): void {
    for (const listener of this.releaseListeners) listener(clip);
  }

  notifyEnded(clip: string): void {
    for (const listener of this.endedListeners) listener(clip);
  }
}
