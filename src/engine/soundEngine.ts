import type { WeaponArchetype } from '../types/game';

/**
 * Shared module-level AudioContext + DynamicsCompressor bus so rapid engine
 * restarts or React StrictMode double-mounts never exhaust browser AudioContext limits.
 */
interface SharedAudioBus {
  ctx: AudioContext;
  compressor: DynamicsCompressorNode;
  noiseBuffer: AudioBuffer;
}

let sharedBus: SharedAudioBus | null = null;

function getSharedAudioBus(): SharedAudioBus | null {
  if (typeof window === 'undefined') return null;

  if (sharedBus && sharedBus.ctx.state !== 'closed') {
    if (sharedBus.ctx.state === 'suspended') {
      sharedBus.ctx.resume().catch(() => {});
    }
    return sharedBus;
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;

  try {
    const ctx = new AudioCtx();
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-12, ctx.currentTime);
    compressor.knee.setValueAtTime(18, ctx.currentTime);
    compressor.ratio.setValueAtTime(8, ctx.currentTime);
    compressor.attack.setValueAtTime(0.002, ctx.currentTime);
    compressor.release.setValueAtTime(0.08, ctx.currentTime);
    compressor.connect(ctx.destination);

    const length = Math.floor(ctx.sampleRate * 0.25);
    const noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    sharedBus = { ctx, compressor, noiseBuffer };
    return sharedBus;
  } catch {
    return null;
  }
}

const MAX_ACTIVE_VOICES = 24;

/**
 * Zero-latency procedural Web Audio synthesizer for crisp Apex-style
 * weapon fire, shield hits, headshots, armor cracks, and kill chimes.
 */
export class SoundEngine {
  private masterGain: GainNode | null = null;
  private boundCtx: AudioContext | null = null;
  private volume = 0.65;
  private activeVoices = 0;
  private lastCategoryTimeMs = new Map<string, number>();
  private disposed = false;

  setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, Number.isFinite(vol) ? vol : 0.65));
    if (this.masterGain && this.boundCtx) {
      this.masterGain.gain.setTargetAtTime(
        this.volume,
        this.boundCtx.currentTime,
        0.01
      );
    }
  }

  dispose() {
    this.disposed = true;
    if (this.masterGain) {
      try {
        this.masterGain.disconnect();
      } catch {
        // Ignore already disconnected nodes
      }
      this.masterGain = null;
    }
    this.boundCtx = null;
    this.lastCategoryTimeMs.clear();
  }

  private ensureOutput(): {
    ctx: AudioContext;
    out: GainNode;
    noiseBuffer: AudioBuffer;
  } | null {
    if (this.disposed || this.volume <= 0.001) return null;
    const bus = getSharedAudioBus();
    if (!bus) return null;

    if (!this.masterGain || this.boundCtx !== bus.ctx) {
      if (this.masterGain) {
        try {
          this.masterGain.disconnect();
        } catch {
          // Ignore
        }
      }
      this.masterGain = bus.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.volume, bus.ctx.currentTime);
      this.masterGain.connect(bus.compressor);
      this.boundCtx = bus.ctx;
    }

    return {
      ctx: bus.ctx,
      out: this.masterGain,
      noiseBuffer: bus.noiseBuffer,
    };
  }

  private canSpawnVoice(category: string, minIntervalMs = 8): boolean {
    if (this.activeVoices >= MAX_ACTIVE_VOICES) return false;
    const nowMs = performance.now();
    const prev = this.lastCategoryTimeMs.get(category) ?? 0;
    if (nowMs - prev < minIntervalMs) return false;
    this.lastCategoryTimeMs.set(category, nowMs);
    return true;
  }

  private trackSource(
    source: AudioScheduledSourceNode,
    nodesToDisconnect: AudioNode[]
  ) {
    this.activeVoices++;
    source.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
      for (const n of nodesToDisconnect) {
        try {
          n.disconnect();
        } catch {
          // Ignore
        }
      }
    };
  }

  playShot(archetype: WeaponArchetype, weaponId?: string) {
    if (!this.canSpawnVoice('shot', 12)) return;
    const audio = this.ensureOutput();
    if (!audio) return;
    const { ctx, out, noiseBuffer } = audio;
    const now = ctx.currentTime;

    // Special taut compound-bow twang & arrow whoosh for Bocek
    if (weaponId === 'bocek_marksman') {
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(2800, now);
      hp.frequency.exponentialRampToValueAtTime(950, now + 0.08);
      hp.Q.setValueAtTime(1.8, now);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.14, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

      const twang = ctx.createOscillator();
      const tGain = ctx.createGain();
      twang.type = 'triangle';
      twang.frequency.setValueAtTime(290, now);
      twang.frequency.exponentialRampToValueAtTime(145, now + 0.11);
      tGain.gain.setValueAtTime(0.22, now);
      tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

      noise.connect(hp);
      hp.connect(nGain);
      nGain.connect(out);
      twang.connect(tGain);
      tGain.connect(out);

      this.trackSource(noise, [noise, hp, nGain]);
      this.trackSource(twang, [twang, tGain]);
      noise.start(now);
      noise.stop(now + 0.1);
      twang.start(now);
      twang.stop(now + 0.13);
      return;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    const noiseGain = ctx.createGain();

    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();

    let stopDelay = 0.24;

    if (archetype === 'smg') {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1950, now);
      filter.Q.setValueAtTime(1.1, now);
      noiseGain.gain.setValueAtTime(0.18, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.048);

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(80, now + 0.045);
      oscGain.gain.setValueAtTime(0.16, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.048);
    } else if (archetype === 'ar') {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1450, now);
      filter.Q.setValueAtTime(0.9, now);
      noiseGain.gain.setValueAtTime(0.22, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.068);

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(185, now);
      osc.frequency.exponentialRampToValueAtTime(62, now + 0.065);
      oscGain.gain.setValueAtTime(0.15, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.068);
    } else if (archetype === 'lmg') {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1080, now);
      filter.Q.setValueAtTime(0.85, now);
      noiseGain.gain.setValueAtTime(0.27, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(148, now);
      osc.frequency.exponentialRampToValueAtTime(46, now + 0.088);
      oscGain.gain.setValueAtTime(0.22, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.092);
    } else if (archetype === 'marksman') {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1850, now);
      filter.frequency.exponentialRampToValueAtTime(420, now + 0.13);
      filter.Q.setValueAtTime(0.8, now);
      noiseGain.gain.setValueAtTime(0.28, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(58, now + 0.13);
      oscGain.gain.setValueAtTime(0.28, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    } else if (archetype === 'sniper') {
      stopDelay = 0.25;
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2800, now);
      filter.frequency.exponentialRampToValueAtTime(160, now + 0.24);
      noiseGain.gain.setValueAtTime(0.46, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.245);

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(128, now);
      osc.frequency.exponentialRampToValueAtTime(28, now + 0.23);
      oscGain.gain.setValueAtTime(0.42, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.245);
    } else if (archetype === 'pistol') {
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2400, now);
      filter.frequency.exponentialRampToValueAtTime(320, now + 0.14);
      noiseGain.gain.setValueAtTime(0.32, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
      oscGain.gain.setValueAtTime(0.34, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    } else {
      // shotgun
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1800, now);
      filter.frequency.exponentialRampToValueAtTime(190, now + 0.22);
      noiseGain.gain.setValueAtTime(0.42, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(135, now);
      osc.frequency.exponentialRampToValueAtTime(32, now + 0.2);
      oscGain.gain.setValueAtTime(0.38, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    }

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(out);

    osc.connect(oscGain);
    oscGain.connect(out);

    this.trackSource(noise, [noise, filter, noiseGain]);
    this.trackSource(osc, [osc, oscGain]);

    noise.start(now);
    noise.stop(now + stopDelay);
    osc.start(now);
    osc.stop(now + stopDelay);
  }

  playHit(kind: 'shield' | 'flesh' | 'head') {
    if (!this.canSpawnVoice('hit', 12)) return;
    const audio = this.ensureOutput();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    if (kind === 'head') {
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();
      osc1.type = 'sine';
      osc2.type = 'triangle';
      osc1.frequency.setValueAtTime(2480, now);
      osc1.frequency.exponentialRampToValueAtTime(1820, now + 0.085);
      osc2.frequency.setValueAtTime(3720, now);
      osc2.frequency.exponentialRampToValueAtTime(2600, now + 0.07);
      gain.gain.setValueAtTime(0.24, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(out);
      this.trackSource(osc1, [osc1, osc2, gain]);
      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + 0.1);
      osc2.stop(now + 0.1);
      return;
    }

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    if (kind === 'shield') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1420, now);
      osc.frequency.exponentialRampToValueAtTime(980, now + 0.045);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(210, now + 0.05);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    }
    osc.connect(gain);
    gain.connect(out);
    this.trackSource(osc, [osc, gain]);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  playShieldCrack() {
    if (!this.canSpawnVoice('crack', 20)) return;
    const audio = this.ensureOutput();
    if (!audio) return;
    const { ctx, out, noiseBuffer } = audio;
    const now = ctx.currentTime;

    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(2200, now);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.32, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    noise.connect(hp);
    hp.connect(nGain);
    nGain.connect(out);
    this.trackSource(noise, [noise, hp, nGain]);
    noise.start(now);
    noise.stop(now + 0.23);

    [1900, 2650, 1180].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      const t = now + idx * 0.025;
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.42, t + 0.14);
      g.gain.setValueAtTime(0.12, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
      osc.connect(g);
      g.connect(out);
      this.trackSource(osc, [osc, g]);
      osc.start(t);
      osc.stop(t + 0.16);
    });
  }

  playKill(isOneClip: boolean) {
    if (!this.canSpawnVoice('kill', 20)) return;
    const audio = this.ensureOutput();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const notes = isOneClip ? [660, 880, 1320] : [580, 870];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.045;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.2, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(gain);
      gain.connect(out);
      this.trackSource(osc, [osc, gain]);
      osc.start(t);
      osc.stop(t + 0.18);
    });
  }

  playReload() {
    if (!this.canSpawnVoice('reload', 40)) return;
    const audio = this.ensureOutput();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.setValueAtTime(620, now + 0.06);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(out);
    this.trackSource(osc, [osc, gain]);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  playOverheat() {
    if (!this.canSpawnVoice('overheat', 40)) return;
    const audio = this.ensureOutput();
    if (!audio) return;
    const { ctx, out, noiseBuffer } = audio;
    const now = ctx.currentTime;

    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(3400, now);
    bp.frequency.exponentialRampToValueAtTime(750, now + 0.24);
    bp.Q.setValueAtTime(1.2, now);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.28, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(out);
    this.trackSource(noise, [noise, bp, nGain]);
    noise.start(now);
    noise.stop(now + 0.25);

    const osc = ctx.createOscillator();
    const oGain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(860, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.22);
    oGain.gain.setValueAtTime(0.14, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(oGain);
    oGain.connect(out);
    this.trackSource(osc, [osc, oGain]);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  playMantle() {
    if (!this.canSpawnVoice('mantle', 30)) return;
    const audio = this.ensureOutput();
    if (!audio) return;
    const { ctx, out, noiseBuffer } = audio;
    const now = ctx.currentTime;

    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(520, now);
    bp.Q.setValueAtTime(1.4, now);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.14, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(out);
    this.trackSource(noise, [noise, bp, nGain]);
    noise.start(now);
    noise.stop(now + 0.09);

    const osc = ctx.createOscillator();
    const oGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(170, now);
    osc.frequency.exponentialRampToValueAtTime(85, now + 0.075);
    oGain.gain.setValueAtTime(0.18, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

    osc.connect(oGain);
    oGain.connect(out);
    this.trackSource(osc, [osc, oGain]);
    osc.start(now);
    osc.stop(now + 0.085);
  }

  playSuperglide(isPerfect: boolean) {
    if (!this.canSpawnVoice('superglide', 30)) return;
    const audio = this.ensureOutput();
    if (!audio) return;
    const { ctx, out, noiseBuffer } = audio;
    const now = ctx.currentTime;

    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(500, now);
    bp.frequency.exponentialRampToValueAtTime(2600, now + 0.16);
    bp.Q.setValueAtTime(1.0, now);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.24, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);

    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(out);
    this.trackSource(noise, [noise, bp, nGain]);
    noise.start(now);
    noise.stop(now + 0.2);

    const notes = isPerfect ? [740, 1110, 1480] : [620, 930];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = isPerfect ? 'triangle' : 'sine';
      const t = now + i * 0.035;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(isPerfect ? 0.18 : 0.13, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(gain);
      gain.connect(out);
      this.trackSource(osc, [osc, gain]);
      osc.start(t);
      osc.stop(t + 0.18);
    });
  }

  playWallBounce(isFull: boolean) {
    if (!this.canSpawnVoice('wallbounce', 30)) return;
    const audio = this.ensureOutput();
    if (!audio) return;
    const { ctx, out, noiseBuffer } = audio;
    const now = ctx.currentTime;

    const thump = ctx.createOscillator();
    const thumpGain = ctx.createGain();
    thump.type = 'triangle';
    thump.frequency.setValueAtTime(210, now);
    thump.frequency.exponentialRampToValueAtTime(75, now + 0.08);
    thumpGain.gain.setValueAtTime(isFull ? 0.24 : 0.18, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    thump.connect(thumpGain);
    thumpGain.connect(out);
    this.trackSource(thump, [thump, thumpGain]);
    thump.start(now);
    thump.stop(now + 0.09);

    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(700, now);
    bp.frequency.exponentialRampToValueAtTime(2100, now + 0.13);
    bp.Q.setValueAtTime(1.1, now);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(isFull ? 0.2 : 0.14, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.145);
    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(out);
    this.trackSource(noise, [noise, bp, nGain]);
    noise.start(now);
    noise.stop(now + 0.155);

    const cue = ctx.createOscillator();
    const cueGain = ctx.createGain();
    cue.type = 'sine';
    cue.frequency.setValueAtTime(isFull ? 820 : 620, now + 0.015);
    cue.frequency.exponentialRampToValueAtTime(isFull ? 1180 : 840, now + 0.12);
    cueGain.gain.setValueAtTime(isFull ? 0.16 : 0.11, now + 0.015);
    cueGain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    cue.connect(cueGain);
    cueGain.connect(out);
    this.trackSource(cue, [cue, cueGain]);
    cue.start(now + 0.015);
    cue.stop(now + 0.14);
  }

  playWallClimbStep(stamina: number) {
    if (!this.canSpawnVoice('climb', 40)) return;
    const audio = this.ensureOutput();
    if (!audio) return;
    const { ctx, out, noiseBuffer } = audio;
    const now = ctx.currentTime;
    const s = Math.max(0, Math.min(1, stamina));

    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(600 + s * 300, now);
    bp.Q.setValueAtTime(1.6, now);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.08 + s * 0.05, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(out);
    this.trackSource(noise, [noise, bp, nGain]);
    noise.start(now);
    noise.stop(now + 0.07);

    const thump = ctx.createOscillator();
    const tGain = ctx.createGain();
    thump.type = 'triangle';
    thump.frequency.setValueAtTime(125 + s * 55, now);
    thump.frequency.exponentialRampToValueAtTime(70, now + 0.06);
    tGain.gain.setValueAtTime(0.09 + s * 0.05, now);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    thump.connect(tGain);
    tGain.connect(out);
    this.trackSource(thump, [thump, tGain]);
    thump.start(now);
    thump.stop(now + 0.07);
  }

  playEnemyShot(distance: number) {
    if (!this.canSpawnVoice('enemy_shot', 24)) return;
    const audio = this.ensureOutput();
    if (!audio) return;
    const { ctx, out, noiseBuffer } = audio;
    const now = ctx.currentTime;
    const atten = 1 / (1 + Math.max(0, distance) * 0.045);
    if (atten < 0.015) return;

    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(980, now);
    bp.Q.setValueAtTime(1.1, now);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.16 * atten, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(out);
    this.trackSource(noise, [noise, bp, nGain]);
    noise.start(now);
    noise.stop(now + 0.08);

    const osc = ctx.createOscillator();
    const oGain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.06);
    oGain.gain.setValueAtTime(0.11 * atten, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(oGain);
    oGain.connect(out);
    this.trackSource(osc, [osc, oGain]);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  playIncomingHit(isShield: boolean, shieldBroke: boolean, knocked: boolean) {
    if (!this.canSpawnVoice('incoming_hit', 16)) return;
    const audio = this.ensureOutput();
    if (!audio) return;
    const { ctx, out, noiseBuffer } = audio;
    const now = ctx.currentTime;

    if (isShield) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(190, now + 0.07);
      g.gain.setValueAtTime(0.2, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
      osc.connect(g);
      g.connect(out);
      this.trackSource(osc, [osc, g]);
      osc.start(now);
      osc.stop(now + 0.08);

      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2800, now);
      bp.Q.setValueAtTime(2.0, now);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.12, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      noise.connect(bp);
      bp.connect(nGain);
      nGain.connect(out);
      this.trackSource(noise, [noise, bp, nGain]);
      noise.start(now);
      noise.stop(now + 0.06);
    } else {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(165, now);
      osc.frequency.exponentialRampToValueAtTime(58, now + 0.085);
      g.gain.setValueAtTime(0.26, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(g);
      g.connect(out);
      this.trackSource(osc, [osc, g]);
      osc.start(now);
      osc.stop(now + 0.095);
    }

    if (shieldBroke) {
      this.playShieldCrack();
    }

    if (knocked) {
      const kOsc = ctx.createOscillator();
      const kGain = ctx.createGain();
      kOsc.type = 'sawtooth';
      kOsc.frequency.setValueAtTime(260, now);
      kOsc.frequency.exponentialRampToValueAtTime(65, now + 0.28);
      kGain.gain.setValueAtTime(0.22, now);
      kGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      kOsc.connect(kGain);
      kGain.connect(out);
      this.trackSource(kOsc, [kOsc, kGain]);
      kOsc.start(now);
      kOsc.stop(now + 0.31);
    }
  }
}
