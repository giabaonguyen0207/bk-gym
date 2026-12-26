let audioContext: AudioContext | null = null;

type WindowWithWebkitAudio = Window & {
  webkitAudioContext?: typeof AudioContext;
};

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const win = window as WindowWithWebkitAudio;
  return window.AudioContext ?? win.webkitAudioContext ?? null;
}

/** Lazily creates and resumes the shared AudioContext inside a user gesture. */
export function unlockAudio(): void {
  try {
    const AudioCtx = getAudioContextConstructor();
    if (!AudioCtx) {
      return;
    }
    if (!audioContext || audioContext.state === 'closed') {
      audioContext = new AudioCtx();
    }
    if (audioContext.state !== 'running') {
      void audioContext.resume().catch(() => {});
    }
  } catch {
    // Gracefully no-op when Web Audio is unavailable or blocked
  }
}

function scheduleTone(
  ctx: AudioContext,
  startTime: number,
  durationSec: number,
  frequencyHz: number,
  peakGain: number,
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = 'sine';
  osc.frequency.setValueAtTime(frequencyHz, startTime);

  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.exponentialRampToValueAtTime(peakGain, startTime + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.onended = () => {
    osc.disconnect();
    gain.disconnect();
  };

  osc.start(startTime);
  osc.stop(startTime + durationSec + 0.01);
}

/** Plays a soft double-beep chime and triggers a short haptic vibration when supported. */
export function playRestCompleteChime(): void {
  try {
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.vibrate === 'function'
    ) {
      navigator.vibrate([120, 60, 120]);
    }
  } catch {
    // Ignore vibration errors on unsupported devices
  }

  if (!audioContext || audioContext.state === 'closed') {
    return;
  }

  try {
    if (audioContext.state !== 'running') {
      void audioContext.resume().catch(() => {});
    }
    const now = audioContext.currentTime;
    scheduleTone(audioContext, now + 0.01, 0.13, 660, 0.12);
    scheduleTone(audioContext, now + 0.18, 0.16, 880, 0.14);
  } catch {
    // Gracefully no-op if scheduling audio fails
  }
}
