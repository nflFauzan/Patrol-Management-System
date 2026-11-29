/**
 * Global Web Audio API Emergency Siren Engine for Web Admin Command Center.
 */

let audioCtx: AudioContext | null = null;
let sirenInterval: ReturnType<typeof setInterval> | null = null;
let isPlaying = false;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return null;
    audioCtx = new AudioCtx();
  }
  return audioCtx;
}

export async function unlockSirenAudio(): Promise<boolean> {
  try {
    const ctx = getCtx();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    return ctx.state === 'running';
  } catch {
    return false;
  }
}

export function startSiren(): void {
  if (isPlaying || typeof window === 'undefined') return;
  const ctx = getCtx();
  if (!ctx) return;

  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }

  isPlaying = true;
  const playBeepCycle = () => {
    try {
      const c = getCtx();
      if (!c || c.state !== 'running') return;
      const now = c.currentTime;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(780, now);
      osc.frequency.linearRampToValueAtTime(1180, now + 0.35);
      osc.frequency.linearRampToValueAtTime(780, now + 0.7);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.22, now + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(now);
      osc.stop(now + 0.75);
    } catch {
      // Ignore autoplay blocks until user interacts
    }
  };

  playBeepCycle();
  sirenInterval = setInterval(playBeepCycle, 850);
}

export function stopSiren(): void {
  isPlaying = false;
  if (sirenInterval) {
    clearInterval(sirenInterval);
    sirenInterval = null;
  }
}
