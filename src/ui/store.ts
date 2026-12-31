export interface Save {
  sound: boolean;
  music: boolean;
  vib: boolean;
  reduced: boolean;
  left: boolean;
  best: number;
  tut: boolean;
  won: boolean;
  daily: number;
  dailyBest: number;
}

const KEY = 'loopbiter';

// Storage can be blocked outright (private mode, embedded frames). The game
// then simply forgets between visits.
export function loadSave(): Save {
  const save: Save = {
    sound: true, music: true, vib: true,
    reduced: typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches,
    left: false, best: 0, tut: false, won: false, daily: 0, dailyBest: 0,
  };
  try {
    Object.assign(save, JSON.parse(localStorage.getItem(KEY) ?? '{}'));
  } catch {
    // blocked or corrupt: keep defaults
  }
  return save;
}

export function storeSave(save: Save): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    // blocked: nothing to do
  }
}
