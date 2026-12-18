import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Clock,
  Download,
  Loader2,
  Music2,
  Play,
  Sparkles,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import type { AcousticBlueprint, Alarm, SoundItem } from '../types';
import { renderBlueprintToWavBlob, soundEngine } from '../lib/audioEngine';
import { getAudioBlob, saveAudioBlob } from '../lib/soundStorage';

interface SoundStudioViewProps {
  sounds: SoundItem[];
  alarms: Alarm[];
  onAddSound: (sound: SoundItem, blob?: Blob) => Promise<void>;
  onDeleteSound: (id: string) => Promise<void>;
  onUpdateSoundDuration: (soundId: string, durationSec: number) => Promise<void>;
  onApplySoundToAlarm: (soundId: string, alarmId: string) => void;
}

const PROMPT_SUGGESTIONS = [
  'Agua de río sobre piedras',
  'Cascada profunda en el bosque',
  'Viento suave entre árboles',
  'Olas lentas en la orilla',
  'Hoguera cálida nocturna',
  'Tormenta suave con lluvia',
];

const DURATION_OPTIONS = [10, 15, 20, 30, 45, 60];

export const SoundStudioView: React.FC<SoundStudioViewProps> = ({
  sounds,
  alarms,
  onAddSound,
  onDeleteSound,
  onUpdateSoundDuration,
  onApplySoundToAlarm,
}) => {
  const [filter, setFilter] = useState<'all' | 'naturaleza' | 'ambiente' | 'melodia' | 'pulso' | 'ai' | 'imported'>('all');
  const [playingId, setPlayingId] = useState<string | null>(null);

  // AI Sound Generator state
  const [prompt, setPrompt] = useState('');
  const [mood, setMood] = useState<'suave' | 'equilibrado' | 'profundo'>('equilibrado');
  const [aiDurationSec, setAiDurationSec] = useState<number>(15);
  const [isGenerating, setIsGenerating] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [draftBlueprint, setDraftBlueprint] = useState<AcousticBlueprint | null>(null);
  const [draftBlob, setDraftBlob] = useState<Blob | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftDuration, setDraftDuration] = useState<number>(15);
  const [isUpdatingDraftDur, setIsUpdatingDraftDur] = useState(false);
  const [isPreviewingDraft, setIsPreviewingDraft] = useState(false);
  const [selectedAlarmForApply, setSelectedAlarmForApply] = useState<string>(alarms[0]?.id ?? '');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  // Inline duration editor state
  const [editingDurationId, setEditingDurationId] = useState<string | null>(null);
  const [updatingDurationId, setUpdatingDurationId] = useState<string | null>(null);

  // File import state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [isImporting, setIsImporting] = useState(false);

  // Quick apply state for library items
  const [applyMenuId, setApplyMenuId] = useState<string | null>(null);
  const [appliedFlashId, setAppliedFlashId] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedAlarmForApply && alarms[0]) {
      setSelectedAlarmForApply(alarms[0].id);
    }
  }, [alarms, selectedAlarmForApply]);

  useEffect(() => {
    return () => {
      soundEngine.stop();
    };
  }, []);

  const filteredSounds = sounds.filter((s) => {
    if (filter === 'all') return true;
    if (filter === 'ai' || filter === 'imported') return s.source === filter;
    return s.category === filter;
  });

  const handleTogglePlay = async (sound: SoundItem) => {
    if (playingId === sound.id) {
      soundEngine.stop();
      setPlayingId(null);
      return;
    }
    setIsPreviewingDraft(false);
    setPlayingId(sound.id);
    await soundEngine.playSound(sound, {
      volume: 92,
      alarmType: 'suave',
      fadeInSec: 1,
      loop: true,
      isPreview: true,
    });
  };

  const handleGenerateAI = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = prompt.trim();
    if (!trimmed) return;

    soundEngine.stop();
    setPlayingId(null);
    setIsPreviewingDraft(false);
    setIsGenerating(true);
    setAiError(null);
    setSavedNotice(null);

    try {
      const response = await fetch('/api/ai/design-sound', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: trimmed, mood, durationSec: aiDurationSec }),
      });
      const contentType = response.headers.get('content-type') ?? '';
      if (!contentType.includes('application/json')) {
        throw new Error(
          'El generador IA requiere el servidor Node activo (en GitHub Pages estático siguen disponibles los 18 sonidos base e importación local).'
        );
      }

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'No se pudo generar el sonido.');
      }

      const blueprint = { ...(data.blueprint as AcousticBlueprint), durationSec: aiDurationSec };
      const wavBlob = await renderBlueprintToWavBlob(blueprint);
      setDraftBlueprint(blueprint);
      setDraftBlob(wavBlob);
      setDraftTitle(blueprint.title || trimmed.slice(0, 32));
      setDraftDuration(aiDurationSec);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al diseñar el sonido.';
      setAiError(msg);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleChangeDraftDuration = async (nextDur: number) => {
    if (!draftBlueprint) return;
    setDraftDuration(nextDur);
    setIsUpdatingDraftDur(true);
    soundEngine.stop();
    setIsPreviewingDraft(false);
    try {
      const updated = { ...draftBlueprint, durationSec: nextDur };
      const wavBlob = await renderBlueprintToWavBlob(updated);
      setDraftBlueprint(updated);
      setDraftBlob(wavBlob);
    } finally {
      setIsUpdatingDraftDur(false);
    }
  };

  const handlePreviewDraft = async () => {
    if (!draftBlueprint || !draftBlob) return;
    if (isPreviewingDraft) {
      soundEngine.stop();
      setIsPreviewingDraft(false);
      return;
    }
    setPlayingId(null);
    setIsPreviewingDraft(true);
    const tempId = 'temp-ai-draft';
    await saveAudioBlob(tempId, draftBlob);
    soundEngine.invalidateCache(tempId);
    await soundEngine.playSound(
      {
        id: tempId,
        name: draftTitle,
        source: 'ai',
        category: draftBlueprint.category,
        durationSec: draftDuration,
        description: draftBlueprint.summary,
        createdAt: new Date().toISOString(),
        hasBlob: true,
      },
      { volume: 92, alarmType: 'suave', fadeInSec: 1, loop: true, isPreview: true }
    );
  };

  const handleSaveDraft = async (applyToAlarm: boolean) => {
    if (!draftBlueprint || !draftBlob) return;
    soundEngine.stop();
    setIsPreviewingDraft(false);

    const id = `ai-${Date.now()}`;
    const newSound: SoundItem = {
      id,
      name: draftTitle.trim() || draftBlueprint.title,
      source: 'ai',
      category: draftBlueprint.category,
      durationSec: draftDuration,
      description: draftBlueprint.summary,
      createdAt: new Date().toISOString(),
      blueprint: { ...draftBlueprint, durationSec: draftDuration },
      hasBlob: true,
      mimeType: 'audio/wav',
    };

    await onAddSound(newSound, draftBlob);
    if (applyToAlarm && selectedAlarmForApply) {
      onApplySoundToAlarm(id, selectedAlarmForApply);
      setSavedNotice(`"${newSound.name}" (${draftDuration}s) guardado y aplicado a la alarma.`);
    } else {
      setSavedNotice(`"${newSound.name}" (${draftDuration}s) guardado en Mis Sonidos.`);
    }
    setDraftBlueprint(null);
    setDraftBlob(null);
    setPrompt('');
  };

  const readAudioDuration = (file: File): Promise<number> => {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(file);
      const audio = new Audio();
      audio.preload = 'metadata';
      audio.onloadedmetadata = () => {
        const dur = Number.isFinite(audio.duration) ? Math.round(audio.duration) : 30;
        URL.revokeObjectURL(url);
        resolve(Math.max(5, dur));
      };
      audio.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(30);
      };
      audio.src = url;
    });
  };

  const handleImportFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setImportError(null);
    setIsImporting(true);

    try {
      for (const file of Array.from(files)) {
        if (!file.type.startsWith('audio/') && !/\.(mp3|wav|ogg|m4a|aac|flac|webm)$/i.test(file.name)) {
          setImportError(`El archivo "${file.name}" no es un formato de audio válido.`);
          continue;
        }
        const durationSec = await readAudioDuration(file);
        const cleanName = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
        const id = `imp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const soundItem: SoundItem = {
          id,
          name: cleanName || 'Audio importado',
          source: 'imported',
          category: 'importado',
          durationSec,
          originalDurationSec: durationSec,
          description: `Archivo local (${(file.size / (1024 * 1024)).toFixed(2)} MB)`,
          createdAt: new Date().toISOString(),
          hasBlob: true,
          mimeType: file.type || 'audio/mpeg',
        };
        await onAddSound(soundItem, file);
      }
    } catch {
      setImportError('No se pudo procesar el archivo de audio.');
    } finally {
      setIsImporting(false);
    }
  };

  const handleChangeLibraryDuration = async (sound: SoundItem, nextDuration: number) => {
    setUpdatingDurationId(sound.id);
    if (playingId === sound.id) {
      soundEngine.stop();
      setPlayingId(null);
    }
    try {
      await onUpdateSoundDuration(sound.id, nextDuration);
    } finally {
      setUpdatingDurationId(null);
    }
  };

  const handleDownloadSound = async (sound: SoundItem) => {
    let blob: Blob | undefined;
    if (sound.hasBlob || sound.source === 'ai' || sound.source === 'imported') {
      blob = await getAudioBlob(sound.id);
    }
    if (!blob && sound.blueprint) {
      blob = await renderBlueprintToWavBlob({ ...sound.blueprint, durationSec: sound.durationSec });
    }
    if (!blob) return;

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const ext = sound.mimeType?.includes('mpeg') ? 'mp3' : 'wav';
    a.download = `${sound.name.toLowerCase().replace(/\s+/g, '-')}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8">
      {/* Top 2-Column Studio: AI Sound Generator + Import Audio */}
      <div className="grid gap-6 lg:grid-cols-12 lg:items-stretch">
        {/* AI Sound Generator */}
        <section className="flex flex-col justify-between rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#131316] lg:col-span-7">
          <div>
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-xl font-semibold tracking-tight">
                  Generador Acústico IA
                </h2>
                <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
                  Respuesta instantánea: describe cualquier sonido natural o melódico y elige su duración.
                </p>
              </div>
              <Sparkles className="h-5 w-5 shrink-0 text-neutral-500 dark:text-neutral-400" />
            </div>

            <form onSubmit={handleGenerateAI} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400">
                  ¿Qué sonido quieres crear?
                </label>
                <div className="mt-2 flex flex-col gap-2.5 sm:flex-row">
                  <input
                    type="text"
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    placeholder="Ej. Agua de río sobre piedras, cascada, viento entre árboles..."
                    className="min-h-[46px] flex-1 rounded-xl border border-neutral-300 bg-[#F9F9F8] px-4 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-900 focus:outline-none dark:border-neutral-700 dark:bg-[#1A1A1E] dark:text-white dark:focus:border-neutral-200"
                  />
                  <button
                    type="submit"
                    disabled={isGenerating || !prompt.trim()}
                    className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-neutral-900 px-5 text-sm font-medium text-white transition hover:bg-neutral-800 disabled:opacity-50 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-200 whitespace-nowrap shrink-0"
                  >
                    {isGenerating ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Creando...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-4 w-4" />
                        <span>Generar sonido</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Character + Duration Selector */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1 rounded-xl bg-neutral-100 p-1 dark:bg-[#1C1C20]">
                  {(['suave', 'equilibrado', 'profundo'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMood(m)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition ${
                        mood === m
                          ? 'bg-white text-neutral-900 shadow-sm dark:bg-[#2A2A30] dark:text-white'
                          : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 text-xs text-neutral-500 dark:text-neutral-400">
                    <Clock className="h-3.5 w-3.5" />
                    <span>Duración:</span>
                  </span>
                  <div className="flex items-center gap-1 rounded-xl bg-neutral-100 p-1 dark:bg-[#1C1C20]">
                    {[10, 15, 30, 45, 60].map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => setAiDurationSec(sec)}
                        className={`rounded-lg px-2.5 py-1 font-mono text-xs font-medium tabular-nums transition ${
                          aiDurationSec === sec
                            ? 'bg-white text-neutral-900 shadow-sm dark:bg-[#2A2A30] dark:text-white'
                            : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white'
                        }`}
                      >
                        {sec}s
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Quick Suggestions */}
              <div className="flex flex-wrap gap-1.5">
                {PROMPT_SUGGESTIONS.map((sug) => (
                  <button
                    key={sug}
                    type="button"
                    onClick={() => setPrompt(sug)}
                    className="rounded-lg border border-neutral-200 px-2.5 py-1 text-xs text-neutral-600 transition hover:border-neutral-400 hover:text-neutral-900 dark:border-neutral-800 dark:text-neutral-400 dark:hover:border-neutral-600 dark:hover:text-neutral-200"
                  >
                    {sug}
                  </button>
                ))}
              </div>
            </form>

            {aiError && (
              <div className="mt-4 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-xs text-red-800 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
                {aiError}
              </div>
            )}

            {savedNotice && (
              <div className="mt-4 flex items-center gap-2 rounded-xl border border-neutral-300 bg-neutral-100 px-4 py-3 text-xs font-medium text-neutral-800 dark:border-neutral-700 dark:bg-[#1C1C20] dark:text-neutral-200">
                <Check className="h-4 w-4 shrink-0" />
                <span>{savedNotice}</span>
              </div>
            )}
          </div>

          {/* Generated Draft Preview */}
          {draftBlueprint && draftBlob && (
            <div className="mt-6 rounded-xl border border-neutral-300 bg-[#F6F6F4] p-4 dark:border-neutral-700 dark:bg-[#1A1A1E]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <input
                    type="text"
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    className="w-full bg-transparent font-display text-base font-semibold focus:outline-none"
                  />
                  <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
                    {draftBlueprint.category} · <span className="font-mono tabular-nums">{draftDuration}s</span> · {draftBlueprint.summary}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={isUpdatingDraftDur}
                  onClick={() => void handlePreviewDraft()}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-neutral-300 bg-white px-3.5 text-xs font-medium text-neutral-900 transition hover:bg-neutral-100 disabled:opacity-50 dark:border-neutral-700 dark:bg-[#25252A] dark:text-white dark:hover:bg-neutral-700"
                >
                  {isPreviewingDraft ? (
                    <>
                      <Square className="h-3.5 w-3.5 fill-current" />
                      <span>Detener</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <span>Escuchar</span>
                    </>
                  )}
                </button>
              </div>

              {/* Adjust Draft Duration */}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-neutral-200 pt-3 dark:border-neutral-700/70">
                <span className="text-xs text-neutral-600 dark:text-neutral-400">
                  Ajustar duración del bucle: <strong className="font-mono tabular-nums">{draftDuration}s</strong>
                </span>
                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min={5}
                    max={60}
                    step={5}
                    value={draftDuration}
                    onChange={(e) => void handleChangeDraftDuration(Number(e.target.value))}
                    className="w-28 cursor-pointer"
                  />
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2.5 border-t border-neutral-200 pt-3.5 dark:border-neutral-700">
                <button
                  type="button"
                  disabled={isUpdatingDraftDur}
                  onClick={() => void handleSaveDraft(false)}
                  className="min-h-[40px] rounded-lg border border-neutral-300 bg-white px-4 text-xs font-medium text-neutral-900 transition hover:bg-neutral-100 dark:border-neutral-700 dark:bg-[#25252A] dark:text-white"
                >
                  Guardar en Mis Sonidos
                </button>

                {alarms.length > 0 && (
                  <div className="flex flex-1 flex-wrap items-center gap-2">
                    <select
                      value={selectedAlarmForApply}
                      onChange={(e) => setSelectedAlarmForApply(e.target.value)}
                      className="min-h-[40px] rounded-lg border border-neutral-300 bg-white px-3 text-xs text-neutral-900 dark:border-neutral-700 dark:bg-[#25252A] dark:text-white"
                    >
                      {alarms.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.time} — {a.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={isUpdatingDraftDur}
                      onClick={() => void handleSaveDraft(true)}
                      className="min-h-[40px] rounded-lg bg-neutral-900 px-4 text-xs font-medium text-white transition hover:bg-neutral-800 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-200"
                    >
                      Guardar y aplicar
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </section>

        {/* Import Downloaded Audio Files */}
        <section className="flex flex-col justify-between rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#131316] lg:col-span-5">
          <div>
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-xl font-semibold tracking-tight">
                  Importar audio local
                </h2>
                <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
                  Sube archivos MP3, WAV, OGG o M4A descargados en tu dispositivo. Se guardan offline.
                </p>
              </div>
              <Music2 className="h-5 w-5 shrink-0 text-neutral-500 dark:text-neutral-400" />
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                void handleImportFiles(e.dataTransfer.files);
              }}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
              }}
              className={`mt-5 flex min-h-[180px] cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed p-6 text-center transition ${
                isDragging
                  ? 'border-neutral-900 bg-neutral-100 dark:border-neutral-100 dark:bg-[#1F1F24]'
                  : 'border-neutral-300 bg-[#F9F9F8] hover:border-neutral-500 dark:border-neutral-700 dark:bg-[#18181C] dark:hover:border-neutral-500'
              }`}
            >
              <Upload className="h-6 w-6 text-neutral-500 dark:text-neutral-400" />
              <p className="mt-3 text-sm font-medium">
                {isImporting ? 'Importando audio...' : 'Arrastra tus archivos de audio aquí'}
              </p>
              <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                o pulsa para seleccionar desde tu móvil o PC
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac,.flac"
                multiple
                onChange={(e) => void handleImportFiles(e.target.files)}
                className="hidden"
              />
            </div>

            {importError && (
              <p className="mt-3 text-xs text-red-600 dark:text-red-400">{importError}</p>
            )}
          </div>

          <p className="mt-4 text-xs text-neutral-500 dark:text-neutral-400">
            Almacenamiento persistente local en IndexedDB · Disponible sin conexión.
          </p>
        </section>
      </div>

      {/* Sound Library */}
      <section className="rounded-2xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#131316]">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-neutral-200 px-6 py-4 dark:border-neutral-800">
          <div>
            <h2 className="font-display text-lg font-semibold tracking-tight">Mis Sonidos</h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              {sounds.length} pistas disponibles · Pulsa en la duración de cualquier sonido para ajustarla
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-xl bg-neutral-100 p-1 dark:bg-[#1C1C20]">
            {[
              { id: 'all', label: 'Todos' },
              { id: 'naturaleza', label: 'Naturaleza' },
              { id: 'ambiente', label: 'Ambiente' },
              { id: 'melodia', label: 'Melodía' },
              { id: 'pulso', label: 'Pulso' },
              { id: 'ai', label: 'IA' },
              { id: 'imported', label: 'Importados' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id as typeof filter)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition whitespace-nowrap shrink-0 ${
                  filter === tab.id
                    ? 'bg-white text-neutral-900 shadow-sm dark:bg-[#2A2A30] dark:text-white'
                    : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredSounds.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              No hay sonidos en esta categoría todavía.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
            {filteredSounds.map((sound) => {
              const isPlaying = playingId === sound.id;
              const isEditingDur = editingDurationId === sound.id;
              const isUpdatingDur = updatingDurationId === sound.id;
              const maxDur = sound.source === 'imported' ? Math.max(60, sound.originalDurationSec ?? 120) : 60;
              const originText =
                sound.source === 'ai' ? 'Generado por IA' : sound.source === 'imported' ? 'Importado' : 'Predefinido';

              return (
                <div
                  key={sound.id}
                  className="px-4 py-4 transition hover:bg-neutral-50 sm:px-6 dark:hover:bg-[#18181C]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex min-w-0 flex-1 items-center gap-3.5">
                      <button
                        type="button"
                        onClick={() => void handleTogglePlay(sound)}
                        aria-label={isPlaying ? `Detener ${sound.name}` : `Reproducir ${sound.name}`}
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition ${
                          isPlaying
                            ? 'border-neutral-900 bg-neutral-900 text-white dark:border-neutral-100 dark:bg-neutral-100 dark:text-neutral-900'
                            : 'border-neutral-300 bg-white text-neutral-800 hover:border-neutral-500 dark:border-neutral-700 dark:bg-[#1D1D22] dark:text-neutral-200'
                        }`}
                      >
                        {isPlaying ? <Square className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current" />}
                      </button>

                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{sound.name}</p>
                        <p className="truncate text-xs text-neutral-500 dark:text-neutral-400">
                          {originText} · {sound.category} · <span className="font-mono tabular-nums">{sound.durationSec}s</span> · {sound.description}
                        </p>
                      </div>
                    </div>

                    <div className="relative flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingDurationId(isEditingDur ? null : sound.id)}
                        title="Ajustar duración del sonido"
                        className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-2.5 font-mono text-xs font-medium tabular-nums transition whitespace-nowrap shrink-0 ${
                          isEditingDur
                            ? 'border-neutral-900 bg-neutral-900 text-white dark:border-neutral-100 dark:bg-neutral-100 dark:text-neutral-900'
                            : 'border-neutral-300 text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800'
                        }`}
                      >
                        <Clock className="h-3.5 w-3.5" />
                        <span>{sound.durationSec}s</span>
                      </button>

                      {alarms.length > 0 && (
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() => setApplyMenuId(applyMenuId === sound.id ? null : sound.id)}
                            className="min-h-[38px] rounded-lg border border-neutral-300 px-3 text-xs font-medium text-neutral-800 transition hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-800 whitespace-nowrap shrink-0"
                          >
                            {appliedFlashId === sound.id ? 'Aplicado' : 'Aplicar'}
                          </button>

                          {applyMenuId === sound.id && (
                            <div className="absolute right-0 top-11 z-20 w-56 rounded-xl border border-neutral-200 bg-white p-1.5 shadow-xl dark:border-neutral-700 dark:bg-[#1C1C20]">
                              {alarms.map((alarm) => (
                                <button
                                  key={alarm.id}
                                  type="button"
                                  onClick={() => {
                                    onApplySoundToAlarm(sound.id, alarm.id);
                                    setApplyMenuId(null);
                                    setAppliedFlashId(sound.id);
                                    setTimeout(() => setAppliedFlashId(null), 1800);
                                  }}
                                  className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs transition hover:bg-neutral-100 dark:hover:bg-neutral-800"
                                >
                                  <span className="truncate font-medium">{alarm.label}</span>
                                  <span className="font-mono text-neutral-500 tabular-nums">{alarm.time}</span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => void handleDownloadSound(sound)}
                        title="Descargar archivo de audio"
                        aria-label={`Descargar ${sound.name}`}
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-200 text-neutral-600 transition hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-400 dark:hover:bg-neutral-800"
                      >
                        <Download className="h-4 w-4" />
                      </button>

                      {sound.source !== 'preset' && (
                        <button
                          type="button"
                          onClick={() => void onDeleteSound(sound.id)}
                          title="Eliminar sonido"
                          aria-label={`Eliminar ${sound.name}`}
                          className="flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-200 text-neutral-600 transition hover:border-red-300 hover:text-red-600 dark:border-neutral-800 dark:text-neutral-400 dark:hover:border-red-900/60 dark:hover:text-red-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Inline Sound Duration Adjuster */}
                  {isEditingDur && (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-neutral-200 bg-[#F9F9F8] px-4 py-3 dark:border-neutral-800 dark:bg-[#1A1A1E]">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-medium text-neutral-700 dark:text-neutral-300">
                          Duración del sonido:
                        </span>
                        <span className="font-mono font-semibold tabular-nums">{sound.durationSec}s</span>
                        {isUpdatingDur && <Loader2 className="h-3.5 w-3.5 animate-spin text-neutral-500" />}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="range"
                          min={5}
                          max={maxDur}
                          step={1}
                          value={sound.durationSec}
                          onChange={(e) => void handleChangeLibraryDuration(sound, Number(e.target.value))}
                          className="w-32 cursor-pointer"
                        />
                        <div className="flex items-center gap-1">
                          {DURATION_OPTIONS.filter((d) => d <= maxDur).map((sec) => (
                            <button
                              key={sec}
                              type="button"
                              onClick={() => void handleChangeLibraryDuration(sound, sec)}
                              className={`rounded-md px-2 py-1 font-mono text-[11px] font-medium tabular-nums transition ${
                                sound.durationSec === sec
                                  ? 'bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900'
                                  : 'border border-neutral-300 bg-white text-neutral-700 dark:border-neutral-700 dark:bg-[#242429] dark:text-neutral-300'
                              }`}
                            >
                              {sec}s
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
