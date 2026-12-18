import type { AcousticBlueprint, AlarmType, SoundItem } from '../types';
import { getAudioBlob, saveAudioBlob } from './soundStorage';

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function createNoiseBuffer(
  ctx: BaseAudioContext,
  type: 'white' | 'pink' | 'brown',
  durationSec: number
): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * durationSec);
  const buffer = ctx.createBuffer(2, length, sampleRate);

  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    if (type === 'white') {
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * 0.65;
      }
    } else if (type === 'pink') {
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.14;
        b6 = white * 0.115926;
      }
    } else {
      let lastOut = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.02 * white) / 1.02;
        data[i] = lastOut * 3.6;
      }
    }

    // Smooth seamless crossfade edges (0.25s)
    const fadeSamples = Math.min(Math.floor(sampleRate * 0.25), Math.floor(length / 8));
    for (let i = 0; i < fadeSamples; i++) {
      const t = i / fadeSamples;
      data[i] *= t;
      data[length - 1 - i] *= t;
    }
  }

  return buffer;
}

function normalizeBuffer(buffer: AudioBuffer, targetPeak = 0.72): AudioBuffer {
  let peak = 0;
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < data.length; i++) {
      const abs = Math.abs(data[i]);
      if (abs > peak) peak = abs;
    }
  }
  if (peak > 0.001) {
    const scale = targetPeak / peak;
    for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < data.length; i++) {
        data[i] = clamp(data[i] * scale, -0.98, 0.98);
      }
    }
  }
  return buffer;
}

function encodeAudioBufferToWav(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const format = 1; // PCM
  const bitDepth = 16;
  const length = buffer.length;
  const blockAlign = (numChannels * bitDepth) / 8;
  const byteRate = sampleRate * blockAlign;
  const dataSize = length * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, format, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitDepth, true);
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let ch = 0; ch < numChannels; ch++) {
    channels.push(buffer.getChannelData(ch));
  }

  let offset = 44;
  for (let i = 0; i < length; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = clamp(channels[ch][i], -1, 1);
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

export async function renderBlueprintToAudioBuffer(blueprint: AcousticBlueprint): Promise<AudioBuffer> {
  const sampleRate = 44100;
  const durationSec = clamp(blueprint.durationSec || 12, 5, 60);
  const ctx = new OfflineAudioContext(2, Math.floor(sampleRate * durationSec), sampleRate);

  const master = ctx.createGain();
  master.gain.setValueAtTime(0.05, 0);
  master.gain.linearRampToValueAtTime(1.0, 0.12);
  master.gain.setValueAtTime(1.0, durationSec - 0.25);
  master.gain.linearRampToValueAtTime(0.05, durationSec);

  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -12;
  compressor.knee.value = 16;
  compressor.ratio.value = 3;
  master.connect(compressor);
  compressor.connect(ctx.destination);

  // 1. Filtered noise layers
  for (const layer of (blueprint.noiseLayers ?? []).slice(0, 4)) {
    const src = ctx.createBufferSource();
    src.buffer = createNoiseBuffer(ctx, layer.type, durationSec);
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = layer.filterType;
    const baseFreq = clamp(layer.baseFreq, 60, 8000);
    filter.frequency.value = baseFreq;
    filter.Q.value = clamp(layer.q, 0.2, 12);

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = clamp(layer.lfoRate, 0.03, 3);
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = clamp(layer.lfoDepth, 0, Math.min(baseFreq * 0.8, 3000));
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    const layerGain = ctx.createGain();
    layerGain.gain.value = clamp(layer.gain, 0.03, 0.85);

    src.connect(filter);
    filter.connect(layerGain);
    layerGain.connect(master);

    src.start(0);
    lfo.start(0);
    src.stop(durationSec);
    lfo.stop(durationSec);
  }

  // 2. Stochastic droplets / leaves / water bubbles
  if (blueprint.droplets?.enabled) {
    const density = clamp(blueprint.droplets.density, 1, 24);
    const totalEvents = Math.floor(durationSec * density);
    const minFreq = clamp(blueprint.droplets.minFreq, 180, 6000);
    const maxFreq = Math.max(minFreq + 120, clamp(blueprint.droplets.maxFreq, 300, 8000));
    const decay = clamp(blueprint.droplets.decay, 0.015, 0.35);
    const gainVal = clamp(blueprint.droplets.gain, 0.03, 0.55);
    const q = clamp(blueprint.droplets.resonance, 1, 18);

    const shortNoise = createNoiseBuffer(ctx, 'white', 0.25);

    for (let i = 0; i < totalEvents; i++) {
      const startAt = 0.05 + Math.random() * (durationSec - 0.35);
      const freq = minFreq + Math.random() * (maxFreq - minFreq);

      const pGain = ctx.createGain();
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.random() * 1.4 - 0.7;

      const burstGain = gainVal * (0.5 + Math.random() * 0.5);
      pGain.gain.setValueAtTime(0.0001, startAt);
      pGain.gain.exponentialRampToValueAtTime(burstGain, startAt + 0.006);
      pGain.gain.exponentialRampToValueAtTime(0.0001, startAt + decay);

      if (q >= 7) {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq * 0.82, startAt);
        osc.frequency.exponentialRampToValueAtTime(freq * 1.38, startAt + decay * 0.75);
        osc.connect(pGain);
        osc.start(startAt);
        osc.stop(startAt + decay + 0.02);
      } else {
        const src = ctx.createBufferSource();
        src.buffer = shortNoise;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = freq;
        bp.Q.value = q;
        src.connect(bp);
        bp.connect(pGain);
        src.start(startAt);
        src.stop(startAt + decay + 0.02);
      }

      pGain.connect(panner);
      panner.connect(master);
    }
  }

  // 3. Harmonic tones / chimes / pads
  for (const tone of (blueprint.harmonicTones ?? []).slice(0, 6)) {
    const freq = clamp(tone.freq, 65, 2400);
    const toneGain = clamp(tone.gain, 0.03, 0.45);

    if (tone.intervalSec <= 0.1) {
      const osc = ctx.createOscillator();
      osc.type = tone.waveform;
      osc.frequency.value = freq;
      osc.detune.value = clamp(tone.detune, -30, 30);

      const g = ctx.createGain();
      g.gain.value = toneGain;

      const lfo = ctx.createOscillator();
      lfo.frequency.value = clamp(tone.lfoRate, 0.05, 1.5);
      const lfoG = ctx.createGain();
      lfoG.gain.value = toneGain * 0.3;
      lfo.connect(lfoG);
      lfoG.connect(g.gain);

      osc.connect(g);
      g.connect(master);
      osc.start(0);
      lfo.start(0);
      osc.stop(durationSec);
      lfo.stop(durationSec);
    } else {
      const interval = clamp(tone.intervalSec, 0.5, 8);
      const decay = clamp(tone.decay, 0.25, 4.5);
      for (let t = 0.04; t < durationSec - 0.35; t += interval) {
        const osc = ctx.createOscillator();
        osc.type = tone.waveform;
        osc.frequency.value = freq;
        osc.detune.value = clamp(tone.detune, -25, 25);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(toneGain, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, Math.min(durationSec - 0.04, t + decay));

        osc.connect(g);
        g.connect(master);
        osc.start(t);
        osc.stop(Math.min(durationSec, t + decay + 0.04));
      }
    }
  }

  const rendered = await ctx.startRendering();
  return normalizeBuffer(rendered, 0.92);
}

export async function renderBlueprintToWavBlob(blueprint: AcousticBlueprint): Promise<Blob> {
  const buffer = await renderBlueprintToAudioBuffer(blueprint);
  return encodeAudioBufferToWav(buffer);
}

export interface PlaybackHandle {
  stop: () => void;
  setVolume: (vol: number) => void;
}

class SoundEngine {
  private audioCtx: AudioContext | null = null;
  private bufferCache = new Map<string, AudioBuffer>();
  private activeStop: (() => void) | null = null;
  private activeGain: GainNode | null = null;
  private activeElement: HTMLAudioElement | null = null;
  private pulseInterval: number | null = null;
  private vibrateInterval: number | null = null;

  public ensureCtx(): AudioContext {
    if (!this.audioCtx || this.audioCtx.state === 'closed') {
      this.audioCtx = new AudioContext();
    }
    if (this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume();
    }
    return this.audioCtx;
  }

  public unlock(): void {
    const ctx = this.ensureCtx();
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
  }

  public invalidateCache(soundId: string): void {
    this.bufferCache.delete(soundId);
  }

  public async rebuildSoundWithDuration(sound: SoundItem, newDurationSec: number): Promise<void> {
    this.bufferCache.delete(sound.id);
    if (sound.blueprint) {
      const updatedBlueprint: AcousticBlueprint = {
        ...sound.blueprint,
        durationSec: clamp(newDurationSec, 5, 60),
      };
      const buf = await renderBlueprintToAudioBuffer(updatedBlueprint);
      this.bufferCache.set(sound.id, buf);
      const wav = encodeAudioBufferToWav(buf);
      await saveAudioBlob(sound.id, wav);
    }
  }

  public async preloadPresets(presets: SoundItem[]): Promise<void> {
    for (const preset of presets) {
      if (this.bufferCache.has(preset.id)) continue;
      try {
        const existing = await getAudioBlob(preset.id);
        if (existing) {
          const ctx = this.ensureCtx();
          const buf = await ctx.decodeAudioData(await existing.arrayBuffer());
          if (Math.abs(buf.duration - preset.durationSec) < 0.8) {
            this.bufferCache.set(preset.id, buf);
            continue;
          }
        }
        if (preset.blueprint) {
          const buf = await renderBlueprintToAudioBuffer({
            ...preset.blueprint,
            durationSec: preset.durationSec,
          });
          this.bufferCache.set(preset.id, buf);
          const wav = encodeAudioBufferToWav(buf);
          await saveAudioBlob(preset.id, wav);
        }
      } catch {
        // Ignore background preload errors
      }
    }
  }

  public stop(): void {
    if (this.pulseInterval !== null) {
      window.clearInterval(this.pulseInterval);
      this.pulseInterval = null;
    }
    if (this.vibrateInterval !== null) {
      window.clearInterval(this.vibrateInterval);
      this.vibrateInterval = null;
    }
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(0);
      } catch {
        // ignore
      }
    }
    if (this.activeStop) {
      this.activeStop();
      this.activeStop = null;
    }
    if (this.activeElement) {
      this.activeElement.pause();
      this.activeElement.src = '';
      this.activeElement = null;
    }
    this.activeGain = null;
  }

  public setVolume(volumePercent: number): void {
    const v = clamp((volumePercent / 100) * 1.35, 0.03, 1.35);
    if (this.activeGain && this.audioCtx) {
      this.activeGain.gain.cancelScheduledValues(this.audioCtx.currentTime);
      this.activeGain.gain.setTargetAtTime(v, this.audioCtx.currentTime, 0.06);
    }
    if (this.activeElement) {
      this.activeElement.volume = clamp(volumePercent / 100, 0.02, 1);
    }
  }

  public playNotificationChime(): void {
    try {
      const ctx = this.ensureCtx();
      const now = ctx.currentTime;
      const notes = [587.33, 880];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        const start = now + idx * 0.12;
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.38, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.55);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.6);
      });
    } catch {
      // ignore if audio context blocked
    }
  }

  private async resolveAudioBuffer(sound: SoundItem): Promise<AudioBuffer | null> {
    const cached = this.bufferCache.get(sound.id);
    if (cached) return cached;

    const ctx = this.ensureCtx();

    // Try IndexedDB first
    try {
      const blob = await getAudioBlob(sound.id);
      if (blob) {
        const arr = await blob.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arr);
        this.bufferCache.set(sound.id, decoded);
        return decoded;
      }
    } catch {
      // Fall through to blueprint synthesis or HTMLAudioElement
    }

    // Synthesize from blueprint if available
    if (sound.blueprint) {
      const rendered = await renderBlueprintToAudioBuffer(sound.blueprint);
      this.bufferCache.set(sound.id, rendered);
      try {
        await saveAudioBlob(sound.id, encodeAudioBufferToWav(rendered));
      } catch {
        // ignore storage quota errors
      }
      return rendered;
    }

    return null;
  }

  public async playSound(
    sound: SoundItem,
    options?: {
      volume?: number;
      alarmType?: AlarmType;
      fadeInSec?: number;
      loop?: boolean;
      vibrate?: boolean;
      isPreview?: boolean;
      onEnded?: () => void;
    }
  ): Promise<PlaybackHandle> {
    this.stop();

    const ctx = this.ensureCtx();
    if (ctx.state === 'suspended') {
      await ctx.resume().catch(() => undefined);
    }

    const rawTarget = clamp((options?.volume ?? 90) / 100, 0.05, 1);
    const targetVol = rawTarget * 1.35;
    const alarmType = options?.alarmType ?? 'suave';
    const loop = options?.loop ?? true;
    const isPreview = options?.isPreview ?? false;
    const fadeInSec = options?.fadeInSec ?? (alarmType === 'progresiva' ? 20 : 1.2);

    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -3;
    limiter.knee.value = 6;
    limiter.ratio.value = 8;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.15;

    const gainNode = ctx.createGain();
    this.activeGain = gainNode;
    const now = ctx.currentTime;

    if (isPreview) {
      // Immediate clear audition with 120ms anti-click ramp
      gainNode.gain.setValueAtTime(0.04, now);
      gainNode.gain.linearRampToValueAtTime(targetVol, now + 0.12);
    } else if (alarmType === 'progresiva') {
      gainNode.gain.setValueAtTime(Math.max(0.28, targetVol * 0.35), now);
      gainNode.gain.linearRampToValueAtTime(targetVol, now + Math.max(4, fadeInSec));
    } else if (alarmType === 'suave') {
      gainNode.gain.setValueAtTime(0.14, now);
      gainNode.gain.linearRampToValueAtTime(targetVol * 0.95, now + 1.1);
    } else if (alarmType === 'intensa') {
      gainNode.gain.setValueAtTime(targetVol * 1.1, now);
    } else if (alarmType === 'vibracion_pulso') {
      gainNode.gain.setValueAtTime(targetVol, now);
      let high = true;
      this.pulseInterval = window.setInterval(() => {
        if (!this.activeGain || !this.audioCtx) return;
        high = !high;
        this.activeGain.gain.setTargetAtTime(
          high ? targetVol : targetVol * 0.22,
          this.audioCtx.currentTime,
          0.12
        );
      }, 2000);
    }

    if (options?.vibrate && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      const triggerVib = () => {
        try {
          navigator.vibrate([350, 180, 350]);
        } catch {
          // ignore
        }
      };
      triggerVib();
      this.vibrateInterval = window.setInterval(triggerVib, 2200);
    }

    gainNode.connect(limiter);
    limiter.connect(ctx.destination);

    // 1. Prefer direct Web Audio Buffer playback (instant, gapless, reliable)
    const buffer = await this.resolveAudioBuffer(sound);
    if (buffer) {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = loop;
      if (sound.source === 'imported' && sound.durationSec > 0 && sound.durationSec < buffer.duration) {
        source.loopStart = 0;
        source.loopEnd = Math.max(1, sound.durationSec);
      }
      source.connect(gainNode);
      if (!loop) {
        source.onended = () => {
          this.stop();
          options?.onEnded?.();
        };
      }
      source.start(0);
      this.activeStop = () => {
        try {
          source.stop();
          source.disconnect();
        } catch {
          // ignore
        }
      };
      return {
        stop: () => this.stop(),
        setVolume: (v: number) => this.setVolume(v),
      };
    }

    // 2. Fallback for rare imported audio codecs via HTMLAudioElement
    const blob = await getAudioBlob(sound.id);
    if (blob) {
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audio.loop = loop;
      audio.volume = targetVol;
      this.activeElement = audio;
      if (!loop) {
        audio.onended = () => {
          this.stop();
          options?.onEnded?.();
        };
      }
      await audio.play().catch(() => undefined);
      this.activeStop = () => {
        audio.pause();
        URL.revokeObjectURL(url);
      };
      return {
        stop: () => this.stop(),
        setVolume: (v: number) => this.setVolume(v),
      };
    }

    // 3. Final safety chime fallback
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = 523.25;
    osc.connect(gainNode);
    osc.start();
    this.activeStop = () => {
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        // ignore
      }
    };

    return {
      stop: () => this.stop(),
      setVolume: (v: number) => this.setVolume(v),
    };
  }
}

export const soundEngine = new SoundEngine();
