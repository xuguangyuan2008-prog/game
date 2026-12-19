// 原创 chiptune 音频：WebAudio 实时合成（方波/三角波），零外部素材
// 全部旋律为原创五声音阶循环；web 与 wx 共用同一合成器（平台仅提供 AudioContext）

import type { SynthCtx } from '../platform/platform.ts';

export type SfxName =
  | 'cursor' | 'confirm' | 'cancel' | 'attack' | 'hit' | 'heal'
  | 'shield' | 'win' | 'lose' | 'levelup'
  | 'coin' | 'chest' | 'warp' | 'inn';

export type MusicTrack = 'title' | 'town' | 'coast' | 'palace' | 'battle' | 'boss' | null;

const midi = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

interface TrackDef {
  lead: number[];
  bass: number[];
  bpm: number;
  leadType: OscillatorType;
}

// 原创中国风五声音阶旋律
const TRACKS: Record<Exclude<MusicTrack, null>, TrackDef> = {
  title: {
    bpm: 84,
    leadType: 'triangle',
    lead: [60, 62, 64, 67, 72, 69, 67, 64, 62, 64, 67, 69, 67, 64, 62, 60],
    bass: [48, 45, 43, 48],
  },
  town: {
    bpm: 100,
    leadType: 'square',
    lead: [64, 67, 69, 72, 69, 67, 64, 62, 60, 62, 64, 67, 64, 62, 60, 57],
    bass: [48, 43, 45, 43],
  },
  coast: {
    bpm: 108,
    leadType: 'square',
    lead: [62, 64, 67, 69, 72, 69, 67, 64, 69, 67, 64, 62, 60, 62, 64, 62],
    bass: [50, 48, 45, 43],
  },
  palace: {
    bpm: 92,
    leadType: 'triangle',
    lead: [57, 60, 64, 67, 64, 60, 55, 57, 60, 64, 69, 67, 64, 60, 57, 55],
    bass: [45, 43, 40, 43],
  },
  battle: {
    bpm: 150,
    leadType: 'square',
    lead: [57, 60, 62, 64, 62, 60, 57, 55, 57, 60, 62, 65, 64, 62, 60, 57],
    bass: [45, 45, 43, 43],
  },
  boss: {
    bpm: 164,
    leadType: 'square',
    lead: [57, 57, 62, 60, 57, 55, 53, 55, 57, 60, 64, 65, 64, 62, 60, 55],
    bass: [45, 41, 43, 40],
  },
};

export class AudioBus {
  enabled = true;
  private ctx: SynthCtx | null;
  private track: MusicTrack = null;
  private step = 0;
  private nextTime = 0;

  constructor(ctx: SynthCtx | null) {
    this.ctx = ctx;
  }

  resume(): void {
    if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume();
  }

  setMusic(t: MusicTrack): void {
    if (this.track === t) return;
    this.track = t;
    this.step = 0;
    if (this.ctx) this.nextTime = this.ctx.currentTime + 0.05;
  }

  /** 每帧调用：提前 0.2s 调度音符，保证无缝循环 */
  update(): void {
    if (!this.ctx || !this.enabled || !this.track) return;
    if (this.ctx.state !== 'running') return;
    if (this.nextTime < this.ctx.currentTime) this.nextTime = this.ctx.currentTime + 0.02;
    const def = TRACKS[this.track];
    const stepDur = 60 / def.bpm / 2; // 八分音符
    while (this.nextTime < this.ctx.currentTime + 0.2) {
      const i = this.step % 16;
      const vol = def.leadType === 'triangle' ? 0.055 : 0.032;
      this.note(midi(def.lead[i]), this.nextTime, stepDur * 0.9, def.leadType, vol);
      if (i % 4 === 0) this.note(midi(def.bass[(this.step / 4) % 4 | 0]), this.nextTime, stepDur * 3.5, 'triangle', 0.05);
      this.step += 1;
      this.nextTime += stepDur;
    }
  }

  sfx(name: SfxName): void {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime;
    const seq = (notes: [number, number, number][], type: OscillatorType, vol = 0.06) => {
      let at = t;
      for (const [m, dur, gap] of notes) {
        this.note(midi(m), at, dur, type, vol);
        at += gap;
      }
    };
    switch (name) {
      case 'cursor': seq([[81, 0.04, 0.04]], 'square', 0.03); break;
      case 'confirm': seq([[76, 0.05, 0.05], [83, 0.07, 0.07]], 'square', 0.04); break;
      case 'cancel': seq([[64, 0.07, 0.07]], 'square', 0.04); break;
      case 'attack': seq([[52, 0.05, 0.04], [40, 0.08, 0.08]], 'square', 0.06); break;
      case 'hit': seq([[35, 0.09, 0.09]], 'square', 0.08); break;
      case 'heal': seq([[72, 0.08, 0.07], [79, 0.12, 0.12]], 'triangle', 0.07); break;
      case 'shield': seq([[60, 0.08, 0.07], [67, 0.08, 0.07], [74, 0.08, 0.07], [81, 0.2, 0.2]], 'triangle', 0.08); break;
      case 'win': seq([[60, 0.12, 0.12], [64, 0.12, 0.12], [67, 0.12, 0.12], [72, 0.3, 0.3]], 'square', 0.06); break;
      case 'lose': seq([[55, 0.25, 0.25], [50, 0.25, 0.25], [45, 0.5, 0.5]], 'triangle', 0.07); break;
      case 'levelup': seq([[67, 0.07, 0.07], [72, 0.07, 0.07], [76, 0.07, 0.07], [79, 0.18, 0.18]], 'square', 0.05); break;
      case 'coin': seq([[84, 0.06, 0.05], [88, 0.1, 0.1]], 'square', 0.04); break;
      case 'chest': seq([[64, 0.08, 0.07], [67, 0.08, 0.07], [72, 0.08, 0.07], [76, 0.22, 0.22]], 'triangle', 0.07); break;
      case 'warp': seq([[55, 0.06, 0.05], [60, 0.06, 0.05], [67, 0.06, 0.05], [74, 0.14, 0.14]], 'triangle', 0.06); break;
      case 'inn': seq([[60, 0.16, 0.16], [64, 0.16, 0.16], [67, 0.16, 0.16], [72, 0.32, 0.32]], 'triangle', 0.065); break;
    }
  }

  private note(freq: number, at: number, dur: number, type: OscillatorType, vol: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(vol, at + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(at);
    osc.stop(at + dur + 0.02);
  }
}
