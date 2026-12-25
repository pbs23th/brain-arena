import { followMute } from "../platform/crazygames";
import { storage } from "../platform/storage";
export type SfxName =
  | "click"
  | "switch"
  | "stamp"
  | "paper"
  | "buzz"
  | "correct"
  | "wrong"
  | "hint"
  | "tick"
  | "urgentTick"
  | "chat"
  | "reveal"
  | "victory"
  | "join"
  | "tileFlip"
  | "wallPlace"
  | "stonePlace"
  | "foul"
  | "railPlace";

export type BgmMode = "off" | "lobby" | "arena" | "urgent";

export interface AudioSettings {
  sfxEnabled: boolean;
  bgmEnabled: boolean;
  sfxVolume: number; // 0..1
  bgmVolume: number; // 0..1
}

const STORAGE_KEY = "brain_arena_audio_v1";

const DEFAULT_SETTINGS: AudioSettings = {
  sfxEnabled: true,
  bgmEnabled: true,
  sfxVolume: 0.72,
  bgmVolume: 0.36,
};

function loadSettings(): AudioSettings {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<AudioSettings>;
    return {
      sfxEnabled: typeof parsed.sfxEnabled === "boolean" ? parsed.sfxEnabled : DEFAULT_SETTINGS.sfxEnabled,
      bgmEnabled: typeof parsed.bgmEnabled === "boolean" ? parsed.bgmEnabled : DEFAULT_SETTINGS.bgmEnabled,
      sfxVolume: typeof parsed.sfxVolume === "number" ? clamp01(parsed.sfxVolume) : DEFAULT_SETTINGS.sfxVolume,
      bgmVolume: typeof parsed.bgmVolume === "number" ? clamp01(parsed.bgmVolume) : DEFAULT_SETTINGS.bgmVolume,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// Cozy Detective Study Jazz progression (Dm9 -> G13 -> Cmaj9 -> A7#5)
const LOBBY_CHORDS: number[][] = [
  [50, 57, 60, 64, 67], // Dm9 (D3, A3, C4, E4, G4)
  [43, 55, 59, 64, 69], // G13
  [48, 55, 59, 62, 67], // Cmaj9
  [45, 55, 61, 65, 69], // A7b13
];
const LOBBY_BASS = [38, 43, 36, 45]; // D2, G2, C2, A2
const LOBBY_MELODY = [74, 72, 69, 67, 69, 72, 76, 74, 72, 69, 67, 64, 67, 69, 71, 69];

// Tense Brain-Survival Ostinato (D Dorian / Minor — The Genius / Detective thriller vibe)
const ARENA_BASS = [38, 38, 41, 43, 38, 38, 45, 43];
const ARENA_PIZZ = [62, 69, 65, 69, 67, 69, 64, 69, 62, 69, 65, 72, 70, 69, 67, 64];
const ARENA_PADS: number[][] = [
  [50, 57, 60, 65], // Dm7
  [46, 53, 57, 62], // Bbmaj7
  [48, 55, 60, 64], // C
  [45, 52, 57, 61], // A7
];

class TabletopSoundEngine {
  private ctx: AudioContext | null = null;
  private sfxGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private settings: AudioSettings = loadSettings();
  private listeners = new Set<(s: AudioSettings) => void>();

  private bgmMode: BgmMode = "off";
  private voiceDucking = false;
  private portalMuted = false;
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private tickToggle = false;
  private lastClickTs = 0;
  private unlocked = false;

  constructor() {
    followMute((muted) => {
      this.portalMuted = muted;
      this.applyGains(false);
    });
    if (typeof window !== "undefined") {
      const unlockHandler = () => {
        this.unlock();
      };
      window.addEventListener("pointerdown", unlockHandler, { passive: true });
      window.addEventListener("keydown", unlockHandler, { passive: true });
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    try {
      if (!this.ctx || this.ctx.state === "closed") {
        const Ctx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctx) return null;
        this.ctx = new Ctx();

        this.sfxGain = this.ctx.createGain();
        this.bgmGain = this.ctx.createGain();
        this.sfxGain.connect(this.ctx.destination);
        this.bgmGain.connect(this.ctx.destination);
        this.applyGains(true);

        // Pre-build 0.6s filtered noise buffer for paper turns, wax stamps, and watch ticks
        const sampleRate = this.ctx.sampleRate;
        const len = Math.floor(sampleRate * 0.6);
        const buf = this.ctx.createBuffer(1, len, sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          data[i] = Math.random() * 2 - 1;
        }
        this.noiseBuffer = buf;
      }
      if (this.ctx.state === "suspended") {
        void this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  public unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (!this.unlocked) {
      this.unlocked = true;
      this.syncBgmLoop();
    } else if (ctx.state === "suspended") {
      void ctx.resume().then(() => this.syncBgmLoop()).catch(() => {});
    }
  }

  public getSettings(): AudioSettings {
    return { ...this.settings };
  }

  public subscribe(fn: (s: AudioSettings) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(this.settings));
    } catch {
      // ignore storage quota
    }
    const snap = this.getSettings();
    this.listeners.forEach((fn) => fn(snap));
  }

  public updateSettings(patch: Partial<AudioSettings>): void {
    this.settings = {
      ...this.settings,
      ...patch,
      sfxVolume: patch.sfxVolume !== undefined ? clamp01(patch.sfxVolume) : this.settings.sfxVolume,
      bgmVolume: patch.bgmVolume !== undefined ? clamp01(patch.bgmVolume) : this.settings.bgmVolume,
    };
    this.applyGains(false);
    this.syncBgmLoop();
    this.emit();
  }

  public setVoiceDucking(active: boolean): void {
    if (this.voiceDucking === active) return;
    this.voiceDucking = active;
    this.applyGains(false);
  }

  public setBgmMode(mode: BgmMode): void {
    if (this.bgmMode === mode) return;
    this.bgmMode = mode;
    this.bgmStep = 0;
    this.syncBgmLoop();
  }

  private applyGains(immediate: boolean): void {
    if (!this.ctx || !this.sfxGain || !this.bgmGain) return;
    const now = this.ctx.currentTime;
    const audible = !this.portalMuted;
    const targetSfx = audible && this.settings.sfxEnabled ? this.settings.sfxVolume : 0;
    const duckFactor = this.voiceDucking ? 0.34 : 1;
    const targetBgm = audible && this.settings.bgmEnabled ? this.settings.bgmVolume * 0.42 * duckFactor : 0;

    if (immediate) {
      this.sfxGain.gain.setValueAtTime(targetSfx, now);
      this.bgmGain.gain.setValueAtTime(targetBgm, now);
    } else {
      this.sfxGain.gain.setTargetAtTime(targetSfx, now, 0.04);
      this.bgmGain.gain.setTargetAtTime(targetBgm, now, 0.14);
    }
  }

  // ---------- Procedural Tabletop BGM Sequencer ----------

  private syncBgmLoop(): void {
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    if (!this.settings.bgmEnabled || this.bgmMode === "off" || !this.unlocked) return;

    const ctx = this.ensureContext();
    if (!ctx) return;

    const stepMs =
      this.bgmMode === "lobby"
        ? 440 // ~68 BPM eighth-feel cozy jazz
        : this.bgmMode === "urgent"
          ? 220 // tense fast pulse
          : 275; // ~109 BPM detective thriller pulse

    this.playBgmStep();
    this.bgmTimer = window.setInterval(() => {
      if (!this.ctx || this.ctx.state !== "running") return;
      if (!this.settings.bgmEnabled || this.bgmMode === "off") return;
      this.playBgmStep();
    }, stepMs);
  }

  private playBgmStep(): void {
    const ctx = this.ctx;
    const dest = this.bgmGain;
    if (!ctx || !dest) return;

    const now = ctx.currentTime + 0.02;
    const step = this.bgmStep++;

    if (this.bgmMode === "lobby") {
      // Bar changes every 8 steps
      const bar = Math.floor(step / 8) % LOBBY_CHORDS.length;
      const beat = step % 8;

      if (beat === 0) {
        // Warm felt-piano chord pad
        const chord = LOBBY_CHORDS[bar];
        chord.forEach((m, idx) => {
          this.synthFeltNote(ctx, dest, midiToFreq(m), now + idx * 0.035, 2.8, 0.075);
        });
        // Upright bass pluck
        this.synthPluck(ctx, dest, midiToFreq(LOBBY_BASS[bar]), now, 1.1, 0.22);
      } else if (beat === 4) {
        // Soft walking fifth bass note
        this.synthPluck(ctx, dest, midiToFreq(LOBBY_BASS[bar] + 7), now, 0.85, 0.16);
      } else if (beat === 2 || beat === 5 || beat === 7) {
        // Occasional delicate study piano motif note
        const melIdx = Math.floor(step / 2) % LOBBY_MELODY.length;
        if ((step + bar) % 3 !== 0) {
          this.synthFeltNote(ctx, dest, midiToFreq(LOBBY_MELODY[melIdx]), now, 0.9, 0.055);
        }
      }
      return;
    }

    // Arena / Urgent: Detective survival pizzicato + soft pulse
    const bar = Math.floor(step / 8) % ARENA_PADS.length;
    const sub = step % 8;
    const isUrgent = this.bgmMode === "urgent";

    // Soft rhythmic wooden tick on every even beat
    if (sub % 2 === 0 && this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(sub === 0 ? 1550 : 2100, now);
      filter.Q.setValueAtTime(6, now);
      const g = ctx.createGain();
      g.gain.setValueAtTime(isUrgent ? 0.09 : 0.05, now);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.045);
      src.connect(filter);
      filter.connect(g);
      g.connect(dest);
      src.start(now);
      src.stop(now + 0.05);
    }

    // Pizzicato ostinato
    const pizzMidi = ARENA_PIZZ[step % ARENA_PIZZ.length];
    this.synthPluck(
      ctx,
      dest,
      midiToFreq(pizzMidi),
      now,
      isUrgent ? 0.22 : 0.3,
      sub % 2 === 0 ? 0.14 : 0.085
    );

    // Low bass anchor on beat 0 & 4
    if (sub === 0 || sub === 4) {
      const bassMidi = ARENA_BASS[(bar * 2 + (sub === 4 ? 1 : 0)) % ARENA_BASS.length];
      this.synthPluck(ctx, dest, midiToFreq(bassMidi), now, 0.65, 0.24);
    }

    // Subtle dark chord swell at start of each bar
    if (sub === 0) {
      const pad = ARENA_PADS[bar];
      pad.forEach((m) => {
        this.synthFeltNote(ctx, dest, midiToFreq(m), now, 1.85, isUrgent ? 0.055 : 0.042);
      });
    }
  }

  private synthFeltNote(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    start: number,
    dur: number,
    amp: number
  ): void {
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const g = ctx.createGain();

    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, start);
    osc2.type = "sine";
    osc2.frequency.setValueAtTime(freq * 2, start);

    lp.type = "lowpass";
    lp.frequency.setValueAtTime(Math.min(1800, freq * 3.2), start);
    lp.frequency.exponentialRampToValueAtTime(Math.max(380, freq * 1.2), start + dur);

    g.gain.setValueAtTime(0.0005, start);
    g.gain.linearRampToValueAtTime(amp, start + 0.035);
    g.gain.exponentialRampToValueAtTime(0.0005, start + dur);

    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.22, start);

    osc.connect(lp);
    osc2.connect(g2);
    g2.connect(lp);
    lp.connect(g);
    g.connect(dest);

    osc.start(start);
    osc2.start(start);
    osc.stop(start + dur + 0.03);
    osc2.stop(start + dur + 0.03);
  }

  private synthPluck(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    start: number,
    dur: number,
    amp: number
  ): void {
    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const g = ctx.createGain();

    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, start);
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(freq * 3.5, start);
    lp.frequency.exponentialRampToValueAtTime(Math.max(180, freq * 1.1), start + dur);

    g.gain.setValueAtTime(0.0008, start);
    g.gain.linearRampToValueAtTime(amp, start + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0008, start + dur);

    osc.connect(lp);
    lp.connect(g);
    g.connect(dest);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }

  // ---------- Tactile Tabletop & Game-Show SFX ----------

  public playSfx(name: SfxName): void {
    if (!this.settings.sfxEnabled || this.settings.sfxVolume <= 0) return;

    if (name === "click") {
      const nowMs = performance.now();
      if (nowMs - this.lastClickTs < 45) return;
      this.lastClickTs = nowMs;
    }

    const ctx = this.ensureContext();
    const dest = this.sfxGain;
    if (!ctx || !dest) return;
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;

    switch (name) {
      case "click": {
        // Warm wooden tile / matchstick click
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(480, now);
        osc.frequency.exponentialRampToValueAtTime(160, now + 0.045);
        g.gain.setValueAtTime(0.24, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
        osc.connect(g);
        g.connect(dest);
        osc.start(now);
        osc.stop(now + 0.055);
        break;
      }

      case "switch": {
        // Heavy brass mechanical toggle snap
        [0, 0.032].forEach((offset, i) => {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = "triangle";
          osc.frequency.setValueAtTime(i === 0 ? 640 : 920, now + offset);
          osc.frequency.exponentialRampToValueAtTime(220, now + offset + 0.03);
          g.gain.setValueAtTime(i === 0 ? 0.22 : 0.28, now + offset);
          g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.035);
          osc.connect(g);
          g.connect(dest);
          osc.start(now + offset);
          osc.stop(now + offset + 0.04);
        });
        break;
      }

      case "stamp": {
        // Deep wax-seal press thud + brass confirmation tone
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(145, now);
        osc.frequency.exponentialRampToValueAtTime(48, now + 0.16);
        g.gain.setValueAtTime(0.55, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
        osc.connect(g);
        g.connect(dest);
        osc.start(now);
        osc.stop(now + 0.2);

        this.playNoiseBurst(ctx, dest, now, 0.08, 700, 1.5, 0.22);
        this.playTone(ctx, dest, 523.25, now + 0.06, 0.22, "triangle", 0.18);
        this.playTone(ctx, dest, 783.99, now + 0.13, 0.32, "triangle", 0.2);
        break;
      }

      case "paper": {
        // Crisp drafting paper turn whoosh
        this.playNoiseBurst(ctx, dest, now, 0.18, 2200, 1.2, 0.18);
        this.playNoiseBurst(ctx, dest, now + 0.06, 0.14, 1400, 1.8, 0.12);
        break;
      }

      case "buzz": {
        // Classic brass hotel desk bell / quiz buzzer chime
        const partials = [
          { freq: 880, amp: 0.34, dur: 0.72 },
          { freq: 1760, amp: 0.22, dur: 0.55 },
          { freq: 2637, amp: 0.14, dur: 0.38 },
          { freq: 3520, amp: 0.08, dur: 0.25 },
        ];
        partials.forEach((p) => {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(p.freq, now);
          g.gain.setValueAtTime(p.amp, now);
          g.gain.exponentialRampToValueAtTime(0.0008, now + p.dur);
          osc.connect(g);
          g.connect(dest);
          osc.start(now);
          osc.stop(now + p.dur + 0.03);
        });
        break;
      }

      case "correct": {
        // Bright ascending warm marimba/bell triad (C5-E5-G5-C6)
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((f, idx) => {
          const t = now + idx * 0.075;
          this.playTone(ctx, dest, f, t, 0.38, "triangle", 0.26);
          this.playTone(ctx, dest, f * 2, t, 0.22, "sine", 0.09);
        });
        break;
      }

      case "wrong": {
        // Warm low double-thud buzzer (clear, never ear-piercing)
        [0, 0.12].forEach((offset, idx) => {
          const osc = ctx.createOscillator();
          const lp = ctx.createBiquadFilter();
          const g = ctx.createGain();
          osc.type = "sawtooth";
          osc.frequency.setValueAtTime(idx === 0 ? 185 : 148, now + offset);
          osc.frequency.exponentialRampToValueAtTime(idx === 0 ? 155 : 112, now + offset + 0.13);
          lp.type = "lowpass";
          lp.frequency.setValueAtTime(520, now + offset);
          g.gain.setValueAtTime(0.24, now + offset);
          g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.15);
          osc.connect(lp);
          lp.connect(g);
          g.connect(dest);
          osc.start(now + offset);
          osc.stop(now + offset + 0.16);
        });
        break;
      }

      case "hint": {
        // Delicate crystalline lightbulb chime
        this.playTone(ctx, dest, 880, now, 0.3, "sine", 0.18);
        this.playTone(ctx, dest, 1318.5, now + 0.09, 0.45, "sine", 0.22);
        break;
      }

      case "tick":
      case "urgentTick": {
        // Mechanical brass pocket-watch tick-tock
        this.tickToggle = !this.tickToggle;
        const urgent = name === "urgentTick";
        const freq = this.tickToggle ? (urgent ? 2900 : 2400) : urgent ? 2250 : 1850;
        this.playNoiseBurst(ctx, dest, now, 0.025, freq, 8, urgent ? 0.34 : 0.2);
        this.playTone(
          ctx,
          dest,
          this.tickToggle ? 1180 : 920,
          now,
          0.03,
          "triangle",
          urgent ? 0.16 : 0.09
        );
        break;
      }

      case "chat": {
        // Soft warm wooden/ink notification pop
        this.playTone(ctx, dest, 698.46, now, 0.08, "sine", 0.13);
        this.playTone(ctx, dest, 880, now + 0.045, 0.09, "sine", 0.11);
        break;
      }

      case "reveal": {
        // Warm closing two-tone chime
        this.playTone(ctx, dest, 587.33, now, 0.26, "triangle", 0.2);
        this.playTone(ctx, dest, 440, now + 0.14, 0.42, "triangle", 0.22);
        break;
      }

      case "victory": {
        // Celebratory warm tabletop brass & marimba fanfare
        const seq = [
          { f: 523.25, t: 0, d: 0.22 },
          { f: 659.25, t: 0.11, d: 0.22 },
          { f: 783.99, t: 0.22, d: 0.24 },
          { f: 1046.5, t: 0.36, d: 0.78 },
          { f: 783.99, t: 0.36, d: 0.78 },
          { f: 659.25, t: 0.36, d: 0.78 },
        ];
        seq.forEach((n) => {
          this.playTone(ctx, dest, n.f, now + n.t, n.d, "triangle", 0.22);
          this.playTone(ctx, dest, n.f * 2, now + n.t, n.d * 0.7, "sine", 0.06);
        });
        break;
      }

      case "join": {
        // Welcoming soft two-note wood chime
        this.playTone(ctx, dest, 440, now, 0.16, "triangle", 0.16);
        this.playTone(ctx, dest, 659.25, now + 0.09, 0.24, "triangle", 0.18);
        break;
      }

      case "tileFlip": {
        // Ivory/ceramic tile flip clack + subtle suspense chime (Black & White)
        this.playNoiseBurst(ctx, dest, now, 0.045, 1950, 4.5, 0.28);
        this.playTone(ctx, dest, 540, now, 0.06, "triangle", 0.2);
        this.playTone(ctx, dest, 760, now + 0.055, 0.14, "sine", 0.14);
        break;
      }

      case "wallPlace": {
        // Heavy wooden/brass wall barrier thud (Wall Go)
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(160, now);
        osc.frequency.exponentialRampToValueAtTime(52, now + 0.14);
        g.gain.setValueAtTime(0.46, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.connect(g);
        g.connect(dest);
        osc.start(now);
        osc.stop(now + 0.17);
        this.playNoiseBurst(ctx, dest, now, 0.07, 620, 2.2, 0.26);
        break;
      }

      case "stonePlace": {
        // Crisp Go/Omok slate stone snap on hardwood board (Blind Omok)
        this.playNoiseBurst(ctx, dest, now, 0.03, 3100, 3.2, 0.36);
        this.playTone(ctx, dest, 980, now, 0.04, "triangle", 0.24);
        this.playTone(ctx, dest, 310, now + 0.006, 0.065, "sine", 0.18);
        break;
      }

      case "foul": {
        // Sharp low-mid warning buzz when bumping a hidden stone
        [0, 0.1].forEach((offset) => {
          const osc = ctx.createOscillator();
          const lp = ctx.createBiquadFilter();
          const g = ctx.createGain();
          osc.type = "sawtooth";
          osc.frequency.setValueAtTime(220, now + offset);
          osc.frequency.exponentialRampToValueAtTime(135, now + offset + 0.12);
          lp.type = "lowpass";
          lp.frequency.setValueAtTime(680, now + offset);
          g.gain.setValueAtTime(0.28, now + offset);
          g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.13);
          osc.connect(lp);
          lp.connect(g);
          g.connect(dest);
          osc.start(now + offset);
          osc.stop(now + offset + 0.14);
        });
        break;
      }

      case "railPlace": {
        // Metallic miniature brass rail clink (Monorail)
        this.playTone(ctx, dest, 1320, now, 0.09, "triangle", 0.18);
        this.playTone(ctx, dest, 1980, now + 0.02, 0.12, "sine", 0.12);
        this.playNoiseBurst(ctx, dest, now, 0.03, 2800, 6, 0.16);
        break;
      }
    }
  }

  private playTone(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    start: number,
    dur: number,
    type: OscillatorType,
    amp: number
  ): void {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    g.gain.setValueAtTime(0.0008, start);
    g.gain.linearRampToValueAtTime(amp, start + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0008, start + dur);
    osc.connect(g);
    g.connect(dest);
    osc.start(start);
    osc.stop(start + dur + 0.03);
  }

  private playNoiseBurst(
    ctx: AudioContext,
    dest: AudioNode,
    start: number,
    dur: number,
    centerFreq: number,
    q: number,
    amp: number
  ): void {
    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(centerFreq, start);
    filter.Q.setValueAtTime(q, start);
    const g = ctx.createGain();
    g.gain.setValueAtTime(amp, start);
    g.gain.exponentialRampToValueAtTime(0.001, start + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(dest);
    src.start(start);
    src.stop(start + dur + 0.02);
  }
}

export const soundEngine = new TabletopSoundEngine();
