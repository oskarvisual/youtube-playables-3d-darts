const STORAGE_KEY = 'yt_playables_3d_darts_save_v1';

const yt = () => globalThis.ytgame ?? null;
const inPlayables = () => Boolean(yt()?.IN_PLAYABLES_ENV);

let firstFrameSent = false;
let gameReadySent = false;

export function notifyFirstFrameReady() {
  if (firstFrameSent) return;
  firstFrameSent = true;
  try {
    yt()?.game?.firstFrameReady?.();
  } catch {
    // Safe no-op outside YouTube
  }
}

export function notifyGameReady() {
  if (gameReadySent) return;
  gameReadySent = true;
  try {
    yt()?.game?.gameReady?.();
  } catch {
    // Safe no-op outside YouTube
  }
}

export function onPause(callback) {
  try {
    return yt()?.system?.onPause?.(callback) ?? (() => {});
  } catch {
    return () => {};
  }
}

export function onResume(callback) {
  try {
    return yt()?.system?.onResume?.(callback) ?? (() => {});
  } catch {
    return () => {};
  }
}

export function isAudioEnabled() {
  try {
    if (!inPlayables()) return true;
    const val = yt()?.system?.isAudioEnabled?.();
    return typeof val === 'boolean' ? val : true;
  } catch {
    return true;
  }
}

export function onAudioEnabledChange(callback) {
  try {
    if (!inPlayables()) return () => {};
    return yt()?.system?.onAudioEnabledChange?.(callback) ?? (() => {});
  } catch {
    return () => {};
  }
}

export async function loadProgress() {
  try {
    if (inPlayables() && yt()?.game?.loadData) {
      const raw = await yt().game.loadData();
      if (raw) return JSON.parse(raw);
    }
  } catch {
    // Fallback to localStorage
  }

  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : { bestScore: 0, bestLevel: 1 };
  } catch {
    return { bestScore: 0, bestLevel: 1 };
  }
}

export async function saveProgress(data) {
  const payload = JSON.stringify({
    bestScore: Number(data.bestScore) || 0,
    bestLevel: Number(data.bestLevel) || 1
  });

  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, payload);
  } catch {
    // Ignore storage errors
  }

  try {
    if (inPlayables() && yt()?.game?.saveData) {
      await yt().game.saveData(payload);
    }
  } catch {
    // Safe no-op
  }
}

export function sendScore(value) {
  try {
    yt()?.engagement?.sendScore?.({ value: Math.max(0, Math.floor(value)) });
  } catch {
    // Safe no-op
  }
}

/**
 * Requests an interstitial ad only when running inside YouTube Playables
 * and the ads API is available. Safe no-op in local development.
 */
export async function showInterstitialIfAvailable(pauseCb, resumeCb) {
  const requestAd = yt()?.ads?.requestInterstitialAd;
  if (!inPlayables() || typeof requestAd !== 'function') {
    return;
  }

  pauseCb?.();
  try {
    await requestAd();
  } catch (err) {
    console.warn('Interstitial ad skipped or unavailable:', err);
  } finally {
    resumeCb?.();
  }
}
