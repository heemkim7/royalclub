const MODE_KEY = 'royalclub_mirage_3d';

export function readHoldem3DMode(): boolean {
  try {
    return localStorage.getItem(MODE_KEY) === '1';
  } catch {
    return false;
  }
}

export function writeHoldem3DMode(enabled: boolean): void {
  try {
    if (enabled) localStorage.setItem(MODE_KEY, '1');
    else localStorage.removeItem(MODE_KEY);
  } catch {
    // ignore storage errors
  }
}
