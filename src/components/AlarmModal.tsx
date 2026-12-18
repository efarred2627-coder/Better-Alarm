import React, { useEffect, useState } from 'react';
import { Volume2, Play, Square, X, Sliders, Sparkles } from 'lucide-react';
import type { Alarm, AlarmType, SoundItem } from '../types';
import { soundEngine } from '../lib/audioEngine';

interface AlarmModalProps {
  alarm: Alarm | null;
  sounds: SoundItem[];
  focusSoundTab?: boolean;
  onSave: (alarm: Alarm) => void;
  onClose: () => void;
  onOpenSoundStudio: () => void;
  onUpdateSoundDuration?: (soundId: string, durationSec: number) => Promise<void>;
}

const WEEK_DAYS = [
  { value: 1, label: 'L' },
  { value: 2, label: 'M' },
  { value: 3, label: 'X' },
  { value: 4, label: 'J' },
  { value: 5, label: 'V' },
  { value: 6, label: 'S' },
  { value: 0, label: 'D' },
];

const ALARM_TYPES: { id: AlarmType; title: string; desc: string }[] = [
  {
    id: 'progresiva',
    title: 'Progresiva',
    desc: 'Sube gradualmente de volumen para evitar sobresaltos.',
  },
  {
    id: 'suave',
    title: 'Suave',
    desc: 'Entrada cálida y constante a volumen moderado.',
  },
  {
    id: 'intensa',
    title: 'Intensa',
    desc: 'Presencia inmediata y nítida para sueño profundo.',
  },
  {
    id: 'vibracion_pulso',
    title: 'Pulso y vibración',
    desc: 'Ciclos rítmicos alternos con vibración háptica.',
  },
];

export const AlarmModal: React.FC<AlarmModalProps> = ({
  alarm,
  sounds,
  focusSoundTab = false,
  onSave,
  onClose,
  onOpenSoundStudio,
  onUpdateSoundDuration,
}) => {
  const [activeTab, setActiveTab] = useState<'general' | 'sonido'>(focusSoundTab ? 'sonido' : 'general');
  const [time, setTime] = useState(alarm?.time ?? '07:30');
  const [label, setLabel] = useState(alarm?.label ?? 'Nueva alarma');
  const [days, setDays] = useState<number[]>(alarm?.days ?? [1, 2, 3, 4, 5]);
  const [type, setType] = useState<AlarmType>(alarm?.type ?? 'progresiva');
  const [soundId, setSoundId] = useState<string>(alarm?.soundId ?? sounds[0]?.id ?? 'preset-amanecer');
  const [volume, setVolume] = useState<number>(alarm?.volume ?? 90);
  const [fadeInSec, setFadeInSec] = useState<number>(alarm?.fadeInSec ?? 30);
  const [snoozeMin, setSnoozeMin] = useState<number>(alarm?.snoozeMin ?? 10);
  const [vibrate, setVibrate] = useState<boolean>(alarm?.vibrate ?? true);
  const [previewPlayingId, setPreviewPlayingId] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab(focusSoundTab ? 'sonido' : 'general');
  }, [focusSoundTab]);

  useEffect(() => {
    return () => {
      soundEngine.stop();
    };
  }, []);

  const toggleDay = (d: number) => {
    setDays((prev) => (prev.includes(d) ? prev.filter((item) => item !== d) : [...prev, d]));
  };

  const handlePreview = async (targetSound: SoundItem) => {
    if (previewPlayingId === targetSound.id) {
      soundEngine.stop();
      setPreviewPlayingId(null);
      return;
    }
    setPreviewPlayingId(targetSound.id);
    await soundEngine.playSound(targetSound, {
      volume,
      alarmType: type,
      fadeInSec: type === 'progresiva' ? 6 : 1.5,
      loop: true,
      vibrate: false,
      isPreview: true,
    });
  };

  const handleVolumeChange = (nextVol: number) => {
    setVolume(nextVol);
    if (previewPlayingId) {
      soundEngine.setVolume(nextVol);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    soundEngine.stop();
    onSave({
      id: alarm?.id ?? `alarm-${Date.now()}`,
      time,
      label: label.trim() || 'Alarma',
      enabled: alarm?.enabled ?? true,
      days,
      type,
      soundId,
      volume,
      fadeInSec,
      snoozeMin,
      vibrate,
      lastTriggeredKey: alarm?.lastTriggeredKey,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-neutral-200 bg-[#F6F6F4] text-[#111113] shadow-2xl sm:rounded-2xl dark:border-neutral-800 dark:bg-[#121214] dark:text-[#F2F2F0]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-neutral-200 px-6 py-4 dark:border-neutral-800">
          <div>
            <h2 className="font-display text-lg font-semibold tracking-tight">
              {focusSoundTab ? 'Panel de sonido y ajuste' : alarm ? 'Editar alarma' : 'Nueva alarma'}
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              {focusSoundTab
                ? 'Ajusta el tipo de alarma, volumen y audio al instante'
                : 'Configura horario, tipo de despertar y paisaje sonoro'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              soundEngine.stop();
              onClose();
            }}
            aria-label="Cerrar panel"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-neutral-500 transition hover:bg-neutral-200 dark:text-neutral-400 dark:hover:bg-neutral-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Segmented Tab Switch */}
        <div className="border-b border-neutral-200 px-6 py-3 dark:border-neutral-800">
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-neutral-200/70 p-1 dark:bg-[#1B1B1E]">
            <button
              type="button"
              onClick={() => setActiveTab('general')}
              className={`rounded-lg py-2 text-xs font-medium transition ${
                activeTab === 'general'
                  ? 'bg-white text-neutral-900 shadow-sm dark:bg-[#27272B] dark:text-white'
                  : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white'
              }`}
            >
              Horario y días
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('sonido')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium transition ${
                activeTab === 'sonido'
                  ? 'bg-white text-neutral-900 shadow-sm dark:bg-[#27272B] dark:text-white'
                  : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white'
              }`}
            >
              <Sliders className="h-3.5 w-3.5" />
              <span>Tipo, ruido y audio</span>
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {activeTab === 'general' ? (
            <>
              {/* Time & Label */}
              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400">
                    Hora de alarma
                  </label>
                  <input
                    type="time"
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                    required
                    className="mt-2 w-full rounded-xl border border-neutral-300 bg-white px-4 py-3 font-mono text-3xl font-semibold tracking-tight text-neutral-900 focus:border-neutral-900 focus:outline-none dark:border-neutral-700 dark:bg-[#19191C] dark:text-white dark:focus:border-neutral-200 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400">
                    Etiqueta
                  </label>
                  <input
                    type="text"
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                    maxLength={40}
                    placeholder="Ej. Despertar laboral"
                    className="mt-2 w-full rounded-xl border border-neutral-300 bg-white px-4 py-3.5 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-900 focus:outline-none dark:border-neutral-700 dark:bg-[#19191C] dark:text-white dark:focus:border-neutral-200"
                  />
                </div>
              </div>

              {/* Repeat Days */}
              <div>
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-neutral-600 dark:text-neutral-400">
                    Repetición semanal
                  </label>
                  <span className="text-xs text-neutral-500 dark:text-neutral-400">
                    {days.length === 0 ? 'Una sola vez' : days.length === 7 ? 'Todos los días' : `${days.length} días`}
                  </span>
                </div>
                <div className="mt-2.5 grid grid-cols-7 gap-2">
                  {WEEK_DAYS.map((day) => {
                    const active = days.includes(day.value);
                    return (
                      <button
                        key={day.value}
                        type="button"
                        onClick={() => toggleDay(day.value)}
                        className={`min-h-[44px] rounded-xl border text-xs font-semibold transition ${
                          active
                            ? 'border-neutral-900 bg-neutral-900 text-white dark:border-neutral-100 dark:bg-neutral-100 dark:text-neutral-900'
                            : 'border-neutral-300 bg-white text-neutral-600 hover:border-neutral-400 dark:border-neutral-700 dark:bg-[#19191C] dark:text-neutral-400 dark:hover:border-neutral-500'
                        }`}
                      >
                        {day.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Snooze & Vibration */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400">
                    Posponer (Snooze)
                  </label>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {[5, 10, 15].map((min) => (
                      <button
                        key={min}
                        type="button"
                        onClick={() => setSnoozeMin(min)}
                        className={`min-h-[42px] rounded-xl border text-xs font-medium tabular-nums transition ${
                          snoozeMin === min
                            ? 'border-neutral-900 bg-neutral-900 text-white dark:border-neutral-100 dark:bg-neutral-100 dark:text-neutral-900'
                            : 'border-neutral-300 bg-white text-neutral-700 dark:border-neutral-700 dark:bg-[#19191C] dark:text-neutral-300'
                        }`}
                      >
                        {min} min
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between rounded-xl border border-neutral-200 bg-white px-4 py-3 dark:border-neutral-800 dark:bg-[#19191C]">
                  <div>
                    <p className="text-sm font-medium">Vibración háptica</p>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">Compatible en móvil</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={vibrate}
                    onClick={() => setVibrate(!vibrate)}
                    className={`relative inline-flex h-7 w-12 items-center rounded-full transition ${
                      vibrate ? 'bg-neutral-900 dark:bg-neutral-100' : 'bg-neutral-300 dark:bg-neutral-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 transform rounded-full transition ${
                        vibrate
                          ? 'translate-x-6 bg-white dark:bg-neutral-900'
                          : 'translate-x-1 bg-white dark:bg-neutral-300'
                      }`}
                    />
                  </button>
                </div>
              </div>
            </>
          ) : (
            <>
              {/* Alarm Type */}
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400">
                  Tipo de alarma
                </label>
                <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
                  {ALARM_TYPES.map((item) => {
                    const selected = type === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setType(item.id)}
                        className={`rounded-xl border p-3.5 text-left transition ${
                          selected
                            ? 'border-neutral-900 bg-neutral-900 text-white dark:border-neutral-100 dark:bg-neutral-100 dark:text-neutral-900'
                            : 'border-neutral-200 bg-white text-neutral-800 hover:border-neutral-400 dark:border-neutral-800 dark:bg-[#19191C] dark:text-neutral-200 dark:hover:border-neutral-600'
                        }`}
                      >
                        <p className="text-sm font-semibold">{item.title}</p>
                        <p
                          className={`mt-1 text-xs leading-relaxed ${
                            selected ? 'text-neutral-300 dark:text-neutral-600' : 'text-neutral-500 dark:text-neutral-400'
                          }`}
                        >
                          {item.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Volume & Fade-in */}
              <div className="grid gap-4 rounded-xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-[#19191C] sm:grid-cols-2">
                <div>
                  <div className="flex items-center justify-between">
                    <label className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-600 dark:text-neutral-400">
                      <Volume2 className="h-3.5 w-3.5" />
                      <span>Nivel de ruido / volumen</span>
                    </label>
                    <span className="font-mono text-xs font-semibold tabular-nums">{volume}%</span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    step={5}
                    value={volume}
                    onChange={(e) => handleVolumeChange(Number(e.target.value))}
                    className="mt-3 w-full cursor-pointer"
                  />
                  <div className="mt-1 flex justify-between text-[11px] text-neutral-400">
                    <span>Susurro</span>
                    <span>Moderado</span>
                    <span>Máximo</span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400">
                    Subida progresiva
                  </label>
                  <div className="mt-2.5 grid grid-cols-4 gap-1.5">
                    {[0, 15, 30, 60].map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => setFadeInSec(sec)}
                        className={`min-h-[40px] rounded-lg border text-xs font-medium tabular-nums transition ${
                          fadeInSec === sec
                            ? 'border-neutral-900 bg-neutral-900 text-white dark:border-neutral-100 dark:bg-neutral-100 dark:text-neutral-900'
                            : 'border-neutral-200 bg-neutral-50 text-neutral-700 dark:border-neutral-700 dark:bg-[#121214] dark:text-neutral-300'
                        }`}
                      >
                        {sec === 0 ? '0s' : `${sec}s`}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Sound Picker */}
              <div>
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-neutral-600 dark:text-neutral-400">
                    Audio / tono de alarma
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.stop();
                      onClose();
                      onOpenSoundStudio();
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-800 underline underline-offset-4 hover:text-black dark:text-neutral-200 dark:hover:text-white"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Importar o crear con IA</span>
                  </button>
                </div>

                <div className="mt-2.5 max-h-60 divide-y divide-neutral-200 overflow-y-auto rounded-xl border border-neutral-200 bg-white dark:divide-neutral-800 dark:border-neutral-800 dark:bg-[#19191C]">
                  {sounds.map((s) => {
                    const isSelected = soundId === s.id;
                    const isPlaying = previewPlayingId === s.id;
                    const originLabel =
                      s.source === 'ai' ? 'Generado IA' : s.source === 'imported' ? 'Importado' : 'Base';
                    return (
                      <div
                        key={s.id}
                        className={`flex items-center justify-between gap-3 px-4 py-3 transition ${
                          isSelected ? 'bg-neutral-100 dark:bg-[#232327]' : 'hover:bg-neutral-50 dark:hover:bg-[#1F1F23]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setSoundId(s.id)}
                          className="flex min-w-0 flex-1 items-center gap-3 text-left"
                        >
                          <span
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                              isSelected
                                ? 'border-neutral-900 bg-neutral-900 dark:border-neutral-100 dark:bg-neutral-100'
                                : 'border-neutral-400 dark:border-neutral-600'
                            }`}
                          >
                            {isSelected && <span className="h-1.5 w-1.5 rounded-full bg-white dark:bg-neutral-900" />}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium">{s.name}</p>
                            <p className="truncate text-xs text-neutral-500 dark:text-neutral-400">
                              {originLabel} · {s.category} · <span className="font-mono tabular-nums">{s.durationSec}s</span>
                            </p>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => void handlePreview(s)}
                          aria-label={isPlaying ? `Detener ${s.name}` : `Probar ${s.name}`}
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-neutral-200 text-neutral-700 transition hover:bg-neutral-200 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-700"
                        >
                          {isPlaying ? <Square className="h-3.5 w-3.5 fill-current" /> : <Play className="h-3.5 w-3.5 fill-current" />}
                        </button>
                      </div>
                    );
                  })}
                </div>

                {/* Selected Sound Duration Slider */}
                {onUpdateSoundDuration && (() => {
                  const selectedSound = sounds.find((s) => s.id === soundId);
                  if (!selectedSound) return null;
                  const maxDur =
                    selectedSound.source === 'imported'
                      ? Math.max(60, selectedSound.originalDurationSec ?? 120)
                      : 60;
                  return (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-neutral-200 bg-white px-4 py-3 dark:border-neutral-800 dark:bg-[#19191C]">
                      <span className="text-xs text-neutral-600 dark:text-neutral-400">
                        Duración de "{selectedSound.name}":{' '}
                        <strong className="font-mono text-neutral-900 dark:text-white tabular-nums">
                          {selectedSound.durationSec}s
                        </strong>
                      </span>
                      <input
                        type="range"
                        min={5}
                        max={maxDur}
                        step={5}
                        value={selectedSound.durationSec}
                        onChange={(e) => void onUpdateSoundDuration(selectedSound.id, Number(e.target.value))}
                        className="w-36 cursor-pointer"
                      />
                    </div>
                  );
                })()}
              </div>
            </>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-neutral-200 pt-4 dark:border-neutral-800">
            <button
              type="button"
              onClick={() => {
                soundEngine.stop();
                onClose();
              }}
              className="min-h-[44px] rounded-xl border border-neutral-300 px-5 text-sm font-medium text-neutral-700 transition hover:bg-neutral-200 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="min-h-[44px] rounded-xl bg-neutral-900 px-6 text-sm font-medium text-white transition hover:bg-neutral-800 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-200"
            >
              Guardar alarma
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
