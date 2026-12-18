export type AlarmType = 'progresiva' | 'suave' | 'intensa' | 'vibracion_pulso';

export type SoundSource = 'preset' | 'imported' | 'ai';

export type SoundCategory = 'naturaleza' | 'ambiente' | 'melodia' | 'pulso' | 'importado';

export interface NoiseLayerRecipe {
  type: 'white' | 'pink' | 'brown';
  filterType: 'lowpass' | 'bandpass' | 'highpass';
  baseFreq: number;
  q: number;
  lfoRate: number;
  lfoDepth: number;
  gain: number;
}

export interface DropletRecipe {
  enabled: boolean;
  density: number; // events per second (1 - 24)
  minFreq: number;
  maxFreq: number;
  decay: number; // seconds (0.02 - 0.4)
  gain: number;
  resonance: number;
}

export interface HarmonicToneRecipe {
  freq: number;
  waveform: 'sine' | 'triangle';
  gain: number;
  lfoRate: number;
  detune: number;
  intervalSec: number; // 0 = continuous pad, > 0 = repeating chime/pulse
  decay: number;
}

export interface AcousticBlueprint {
  title: string;
  category: 'naturaleza' | 'ambiente' | 'melodia' | 'pulso';
  summary: string;
  durationSec: number;
  noiseLayers: NoiseLayerRecipe[];
  droplets: DropletRecipe;
  harmonicTones: HarmonicToneRecipe[];
}

export interface SoundItem {
  id: string;
  name: string;
  source: SoundSource;
  category: SoundCategory;
  durationSec: number;
  originalDurationSec?: number;
  description: string;
  createdAt: string;
  blueprint?: AcousticBlueprint;
  hasBlob?: boolean;
  mimeType?: string;
}

export interface Alarm {
  id: string;
  time: string; // "HH:MM"
  label: string;
  enabled: boolean;
  days: number[]; // 0=Dom, 1=Lun ... 6=Sab. Empty = una sola vez
  type: AlarmType;
  soundId: string;
  volume: number; // 0 - 100
  fadeInSec: number; // 0, 15, 30, 60
  snoozeMin: number; // 5, 10, 15
  vibrate: boolean;
  lastTriggeredKey?: string;
}

export interface SleepLog {
  id: string;
  date: string; // "YYYY-MM-DD" (wake date)
  bedtime: string; // "HH:MM"
  wakeTime: string; // "HH:MM"
  durationMinutes: number;
  quality: 1 | 2 | 3 | 4 | 5;
  notes?: string;
  alarmId?: string;
}

export interface ScheduledPushNotification {
  id: string;
  title: string;
  body: string;
  time: string; // "HH:MM"
  days: number[]; // 0..6, empty = once
  category: 'sueño' | 'bienestar' | 'recordatorio' | 'personalizada';
  enabled: boolean;
  lastSentKey?: string;
}

export type AppSection = 'alarms' | 'sounds' | 'sleep' | 'notifications';
