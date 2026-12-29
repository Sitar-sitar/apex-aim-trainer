import type { WeaponArchetype } from '../types/game';

/**
 * Zero-latency procedural Web Audio synthesizer for crisp Apex-style
 * weapon fire, shield hits, headshots, armor cracks, and kill chimes.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private volume = 0.65;

  setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
  }

  private ensureContext(): AudioContext | null {
    if (this.volume <= 0.001) return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.noiseBuffer && this.ctx) {
      const length = Math.floor(this.ctx.sampleRate * 0.25);
      const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
    }
    return this.ctx;
  }

  playShot(archetype: WeaponArchetype, weaponId?: string) {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const master = this.volume;

    // Special taut compound-bow twang & arrow whoosh for Bocek
    if (weaponId === 'bocek_marksman') {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(2800, now);
      hp.frequency.exponentialRampToValueAtTime(950, now + 0.08);
      hp.Q.setValueAtTime(1.8, now);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.14 * master, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

      const twang = ctx.createOscillator();
      const tGain = ctx.createGain();
      twang.type = 'triangle';
      twang.frequency.setValueAtTime(290, now);
      twang.frequency.exponentialRampToValueAtTime(145, now + 0.11);
      tGain.gain.setValueAtTime(0.22 * master, now);
      tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

      noise.connect(hp);
      hp.connect(nGain);
      nGain.connect(ctx.destination);
      twang.connect(tGain);
      tGain.connect(ctx.destination);

      noise.start(now);
      noise.stop(now + 0.1);
      twang.start(now);
      twang.stop(now + 0.13);
      return;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    const noiseGain = ctx.createGain();

    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();

    let stopDelay = 0.24;

    if (archetype === 'smg') {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1950, now);
      filter.Q.setValueAtTime(1.1, now);
      noiseGain.gain.setValueAtTime(0.18 * master, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.048);

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(80, now + 0.045);
      oscGain.gain.setValueAtTime(0.16 * master, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.048);
    } else if (archetype === 'ar') {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1450, now);
      filter.Q.setValueAtTime(0.9, now);
      noiseGain.gain.setValueAtTime(0.22 * master, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.068);

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(185, now);
      osc.frequency.exponentialRampToValueAtTime(62, now + 0.065);
      oscGain.gain.setValueAtTime(0.15 * master, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.068);
    } else if (archetype === 'lmg') {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1080, now);
      filter.Q.setValueAtTime(0.85, now);
      noiseGain.gain.setValueAtTime(0.27 * master, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(148, now);
      osc.frequency.exponentialRampToValueAtTime(46, now + 0.088);
      oscGain.gain.setValueAtTime(0.22 * master, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.092);
    } else if (archetype === 'marksman') {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1850, now);
      filter.frequency.exponentialRampToValueAtTime(420, now + 0.13);
      filter.Q.setValueAtTime(0.8, now);
      noiseGain.gain.setValueAtTime(0.28 * master, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(58, now + 0.13);
      oscGain.gain.setValueAtTime(0.28 * master, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    } else if (archetype === 'sniper') {
      stopDelay = 0.25;
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2800, now);
      filter.frequency.exponentialRampToValueAtTime(160, now + 0.24);
      noiseGain.gain.setValueAtTime(0.46 * master, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.245);

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(128, now);
      osc.frequency.exponentialRampToValueAtTime(28, now + 0.23);
      oscGain.gain.setValueAtTime(0.42 * master, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.245);
    } else if (archetype === 'pistol') {
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2400, now);
      filter.frequency.exponentialRampToValueAtTime(320, now + 0.14);
      noiseGain.gain.setValueAtTime(0.32 * master, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
      oscGain.gain.setValueAtTime(0.34 * master, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    } else {
      // shotgun
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1800, now);
      filter.frequency.exponentialRampToValueAtTime(190, now + 0.22);
      noiseGain.gain.setValueAtTime(0.42 * master, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(135, now);
      osc.frequency.exponentialRampToValueAtTime(32, now + 0.2);
      oscGain.gain.setValueAtTime(0.38 * master, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    }

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);

    noise.start(now);
    noise.stop(now + stopDelay);
    osc.start(now);
    osc.stop(now + stopDelay);
  }

  playHit(kind: 'shield' | 'flesh' | 'head') {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const master = this.volume;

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
      gain.gain.setValueAtTime(0.24 * master, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(ctx.destination);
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
      gain.gain.setValueAtTime(0.16 * master, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(210, now + 0.05);
      gain.gain.setValueAtTime(0.18 * master, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    }
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  playShieldCrack() {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const master = this.volume;

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(2200, now);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.32 * master, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    noise.connect(hp);
    hp.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.23);

    [1900, 2650, 1180].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      const t = now + idx * 0.025;
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.42, t + 0.14);
      g.gain.setValueAtTime(0.12 * master, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.16);
    });
  }

  playKill(isOneClip: boolean) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const master = this.volume;

    const notes = isOneClip ? [660, 880, 1320] : [580, 870];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.045;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.2 * master, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.18);
    });
  }

  playReload() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const master = this.volume;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.setValueAtTime(620, now + 0.06);
    gain.gain.setValueAtTime(0.08 * master, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  playOverheat() {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const master = this.volume;

    // Thermal steam vent hiss
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(3400, now);
    bp.frequency.exponentialRampToValueAtTime(750, now + 0.24);
    bp.Q.setValueAtTime(1.2, now);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.28 * master, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.25);

    // Descending plasma overheat warning tone
    const osc = ctx.createOscillator();
    const oGain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(860, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.22);
    oGain.gain.setValueAtTime(0.14 * master, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(oGain);
    oGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  playMantle() {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const master = this.volume;

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(520, now);
    bp.Q.setValueAtTime(1.4, now);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.14 * master, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.09);

    const osc = ctx.createOscillator();
    const oGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(170, now);
    osc.frequency.exponentialRampToValueAtTime(85, now + 0.075);
    oGain.gain.setValueAtTime(0.18 * master, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

    osc.connect(oGain);
    oGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.085);
  }

  playSuperglide(isPerfect: boolean) {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const master = this.volume;

    // Punchy aerodynamic whoosh
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(500, now);
    bp.frequency.exponentialRampToValueAtTime(2600, now + 0.16);
    bp.Q.setValueAtTime(1.0, now);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.24 * master, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);

    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.2);

    // Crisp confirmation chime
    const notes = isPerfect ? [740, 1110, 1480] : [620, 930];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = isPerfect ? 'triangle' : 'sine';
      const t = now + i * 0.035;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime((isPerfect ? 0.18 : 0.13) * master, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.18);
    });
  }

  playWallBounce(isFull: boolean) {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const master = this.volume;

    // Boot-kick impact thump
    const thump = ctx.createOscillator();
    const thumpGain = ctx.createGain();
    thump.type = 'triangle';
    thump.frequency.setValueAtTime(210, now);
    thump.frequency.exponentialRampToValueAtTime(75, now + 0.08);
    thumpGain.gain.setValueAtTime((isFull ? 0.24 : 0.18) * master, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    thump.connect(thumpGain);
    thumpGain.connect(ctx.destination);
    thump.start(now);
    thump.stop(now + 0.09);

    // Brisk upward air whoosh
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(700, now);
    bp.frequency.exponentialRampToValueAtTime(2100, now + 0.13);
    bp.Q.setValueAtTime(1.1, now);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime((isFull ? 0.2 : 0.14) * master, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.145);
    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.155);

    // Crisp bounce pitch cue
    const cue = ctx.createOscillator();
    const cueGain = ctx.createGain();
    cue.type = 'sine';
    cue.frequency.setValueAtTime(isFull ? 820 : 620, now + 0.015);
    cue.frequency.exponentialRampToValueAtTime(isFull ? 1180 : 840, now + 0.12);
    cueGain.gain.setValueAtTime((isFull ? 0.16 : 0.11) * master, now + 0.015);
    cueGain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    cue.connect(cueGain);
    cueGain.connect(ctx.destination);
    cue.start(now + 0.015);
    cue.stop(now + 0.14);
  }

  playWallClimbStep(stamina: number) {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const master = this.volume;
    const s = Math.max(0, Math.min(1, stamina));

    // Short scuff noise scaled subtly by remaining stamina
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(600 + s * 300, now);
    bp.Q.setValueAtTime(1.6, now);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime((0.08 + s * 0.05) * master, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.07);

    // Soft low-mid hand-plant thump
    const thump = ctx.createOscillator();
    const tGain = ctx.createGain();
    thump.type = 'triangle';
    thump.frequency.setValueAtTime(125 + s * 55, now);
    thump.frequency.exponentialRampToValueAtTime(70, now + 0.06);
    tGain.gain.setValueAtTime((0.09 + s * 0.05) * master, now);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    thump.connect(tGain);
    tGain.connect(ctx.destination);
    thump.start(now);
    thump.stop(now + 0.07);
  }

  playEnemyShot(distance: number) {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const atten = 1 / (1 + Math.max(0, distance) * 0.045);
    const vol = this.volume * atten;
    if (vol < 0.01) return;

    // Distinct lower-pitched muffled enemy rifle crack
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(980, now);
    bp.Q.setValueAtTime(1.1, now);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.16 * vol, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.08);

    const osc = ctx.createOscillator();
    const oGain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.06);
    oGain.gain.setValueAtTime(0.11 * vol, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(oGain);
    oGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  playIncomingHit(isShield: boolean, shieldBroke: boolean, knocked: boolean) {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const master = this.volume;

    if (isShield) {
      // Crisp electric shield impact thud + short zap
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(190, now + 0.07);
      g.gain.setValueAtTime(0.2 * master, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.08);

      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2800, now);
      bp.Q.setValueAtTime(2.0, now);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.12 * master, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      noise.connect(bp);
      bp.connect(nGain);
      nGain.connect(ctx.destination);
      noise.start(now);
      noise.stop(now + 0.06);
    } else {
      // Punchy low dull flesh impact thud
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(165, now);
      osc.frequency.exponentialRampToValueAtTime(58, now + 0.085);
      g.gain.setValueAtTime(0.26 * master, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(g);
      g.connect(ctx.destination);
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
      kGain.gain.setValueAtTime(0.22 * master, now);
      kGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      kOsc.connect(kGain);
      kGain.connect(ctx.destination);
      kOsc.start(now);
      kOsc.stop(now + 0.31);
    }
  }
}
