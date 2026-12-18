import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlarmClock,
  Bell,
  Moon,
  Music,
  Play,
  Plus,
  Sliders,
  Sun,
  Trash2,
} from 'lucide-react';
import type {
  Alarm,
  AppSection,
  ScheduledPushNotification,
  SleepLog,
  SoundItem,
} from './types';
import {
  createInitialSleepLogs,
  DEFAULT_ALARMS,
  DEFAULT_NOTIFICATIONS,
  PRESET_SOUNDS,
} from './lib/presets';
import { deleteAudioBlob, saveAudioBlob } from './lib/soundStorage';
import { soundEngine } from './lib/audioEngine';
import { AlarmModal } from './components/AlarmModal';
import { RingingOverlay, type RingPhase } from './components/RingingOverlay';
import { SoundStudioView } from './components/SoundStudioView';
import { SleepTrackerView } from './components/SleepTrackerView';
import { PushNotificationsView } from './components/PushNotificationsView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';

const STORAGE_KEYS = {
  theme: 'noctis_theme_v1',
  alarms: 'noctis_alarms_v1',
  sounds: 'noctis_sounds_v1',
  presetDurations: 'noctis_preset_durations_v1',
  sleepLogs: 'noctis_sleep_logs_v1',
  sleepGoal: 'noctis_sleep_goal_v1',
  activeSleepStart: 'noctis_active_sleep_start_v1',
  notifications: 'noctis_notifications_v1',
};

const DAY_SHORT: Record<number, string> = {
  1: 'L',
  2: 'M',
  3: 'X',
  4: 'J',
  5: 'V',
  6: 'S',
  0: 'D',
};

const ALARM_TYPE_LABEL: Record<Alarm['type'], string> = {
  progresiva: 'Progresiva',
  suave: 'Suave',
  intensa: 'Intensa',
  vibracion_pulso: 'Pulso y vibración',
};

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function getNextAlarmInfo(alarms: Alarm[], now: Date): { alarm: Alarm; diffText: string } | null {
  const enabled = alarms.filter((a) => a.enabled);
  if (enabled.length === 0) return null;

  let bestAlarm: Alarm | null = null;
  let bestDiffMs = Infinity;

  for (const alarm of enabled) {
    const [hh, mm] = alarm.time.split(':').map(Number);
    for (let offset = 0; offset <= 7; offset++) {
      const candidate = new Date(now);
      candidate.setDate(now.getDate() + offset);
      candidate.setHours(hh, mm, 0, 0);
      if (candidate.getTime() <= now.getTime()) continue;
      if (alarm.days.length > 0 && !alarm.days.includes(candidate.getDay())) continue;

      const diff = candidate.getTime() - now.getTime();
      if (diff < bestDiffMs) {
        bestDiffMs = diff;
        bestAlarm = alarm;
      }
      break;
    }
  }

  if (!bestAlarm) return null;
  const totalMins = Math.ceil(bestDiffMs / 60000);
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  const diffText = hours > 0 ? `en ${hours}h ${mins}m` : `en ${mins}m`;
  return { alarm: bestAlarm, diffText };
}

export default function App() {
  const [isDark, setIsDark] = useState<boolean>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.theme);
    return saved ? saved === 'dark' : true;
  });
  const [section, setSection] = useState<AppSection>('alarms');
  const [now, setNow] = useState<Date>(() => new Date());

  const [alarms, setAlarms] = useState<Alarm[]>(() =>
    loadJson<Alarm[]>(STORAGE_KEYS.alarms, DEFAULT_ALARMS)
  );
  const [customSounds, setCustomSounds] = useState<SoundItem[]>(() =>
    loadJson<SoundItem[]>(STORAGE_KEYS.sounds, [])
  );
  const [presetDurations, setPresetDurations] = useState<Record<string, number>>(() =>
    loadJson<Record<string, number>>(STORAGE_KEYS.presetDurations, {})
  );
  const [sleepLogs, setSleepLogs] = useState<SleepLog[]>(() =>
    loadJson<SleepLog[]>(STORAGE_KEYS.sleepLogs, createInitialSleepLogs())
  );
  const [sleepGoalHours, setSleepGoalHours] = useState<number>(() =>
    loadJson<number>(STORAGE_KEYS.sleepGoal, 8)
  );
  const [activeSleepStart, setActiveSleepStart] = useState<string | null>(() =>
    localStorage.getItem(STORAGE_KEYS.activeSleepStart)
  );
  const [notifications, setNotifications] = useState<ScheduledPushNotification[]>(() =>
    loadJson<ScheduledPushNotification[]>(STORAGE_KEYS.notifications, DEFAULT_NOTIFICATIONS)
  );

  // Modal & Ringing state
  const [editingAlarm, setEditingAlarm] = useState<Alarm | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalFocusSound, setModalFocusSound] = useState(false);

  const [ringingAlarm, setRingingAlarm] = useState<Alarm | null>(null);
  const [ringPhase, setRingPhase] = useState<RingPhase>('ringing');
  const [snoozeTarget, setSnoozeTarget] = useState<{ alarmId: string; triggerAtMs: number } | null>(
    null
  );
  const [inAppToast, setInAppToast] = useState<{ title: string; body: string } | null>(null);
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );

  const allSounds = useMemo(() => {
    const mergedPresets = PRESET_SOUNDS.map((p) => {
      const override = presetDurations[p.id];
      if (!override) return p;
      return {
        ...p,
        durationSec: override,
        blueprint: p.blueprint ? { ...p.blueprint, durationSec: override } : undefined,
      };
    });
    return [...customSounds, ...mergedPresets];
  }, [customSounds, presetDurations]);

  // Sync theme to <html> & theme-color meta
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', isDark);
    localStorage.setItem(STORAGE_KEYS.theme, isDark ? 'dark' : 'light');
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#0B0B0C' : '#F6F6F4');
    }
  }, [isDark]);

  // Persist domain states
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.alarms, JSON.stringify(alarms));
  }, [alarms]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.sounds, JSON.stringify(customSounds));
  }, [customSounds]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.presetDurations, JSON.stringify(presetDurations));
  }, [presetDurations]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.sleepLogs, JSON.stringify(sleepLogs));
  }, [sleepLogs]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.sleepGoal, JSON.stringify(sleepGoalHours));
  }, [sleepGoalHours]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.notifications, JSON.stringify(notifications));
  }, [notifications]);

  // Preload preset audio buffers and unlock Web Audio on first user interaction
  useEffect(() => {
    void soundEngine.preloadPresets(PRESET_SOUNDS);
    const unlockAudio = () => {
      soundEngine.unlock();
    };
    window.addEventListener('pointerdown', unlockAudio, { once: true });
    window.addEventListener('keydown', unlockAudio, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
  }, []);

  const dispatchNotification = useCallback(async (title: string, body: string) => {
    soundEngine.playNotificationChime();
    setInAppToast({ title, body });
    setTimeout(() => setInAppToast(null), 5000);

    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;

    const iconUrl = `${import.meta.env.BASE_URL}pwa-192x192.png`;
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      if (reg && 'showNotification' in reg) {
        await reg.showNotification(title, {
          body,
          icon: iconUrl,
          badge: iconUrl,
        });
      } else {
        new Notification(title, { body, icon: iconUrl });
      }
    } catch {
      // Fallback already shown via in-app toast
    }
  }, []);

  const triggerAlarm = useCallback(
    async (alarm: Alarm) => {
      const sound = allSounds.find((s) => s.id === alarm.soundId) ?? allSounds[0];
      setRingingAlarm(alarm);
      setRingPhase('ringing');
      if (sound) {
        await soundEngine.playSound(sound, {
          volume: alarm.volume,
          alarmType: alarm.type,
          fadeInSec: alarm.fadeInSec,
          loop: true,
          vibrate: alarm.vibrate,
        });
      }
      void dispatchNotification(`Alarma · ${alarm.time}`, alarm.label);
    },
    [allSounds, dispatchNotification]
  );

  // 1-second clock & scheduler loop
  useEffect(() => {
    const timer = window.setInterval(() => {
      const current = new Date();
      setNow(current);

      const hhmm = `${String(current.getHours()).padStart(2, '0')}:${String(
        current.getMinutes()
      ).padStart(2, '0')}`;
      const minuteKey = `${current.getFullYear()}-${current.getMonth() + 1}-${current.getDate()} ${hhmm}`;
      const dayOfWeek = current.getDay();

      // Check snooze
      if (snoozeTarget && current.getTime() >= snoozeTarget.triggerAtMs && !ringingAlarm) {
        const snoozed = alarms.find((a) => a.id === snoozeTarget.alarmId);
        setSnoozeTarget(null);
        if (snoozed) {
          void triggerAlarm(snoozed);
        }
      }

      // Check scheduled alarms
      if (!ringingAlarm) {
        const dueAlarm = alarms.find(
          (a) =>
            a.enabled &&
            a.time === hhmm &&
            a.lastTriggeredKey !== minuteKey &&
            (a.days.length === 0 || a.days.includes(dayOfWeek))
        );
        if (dueAlarm) {
          setAlarms((prev) =>
            prev.map((a) =>
              a.id === dueAlarm.id
                ? {
                    ...a,
                    lastTriggeredKey: minuteKey,
                    enabled: a.days.length === 0 ? false : a.enabled,
                  }
                : a
            )
          );
          void triggerAlarm(dueAlarm);
        }
      }

      // Check scheduled push notifications
      const dueNotif = notifications.find(
        (n) =>
          n.enabled &&
          n.time === hhmm &&
          n.lastSentKey !== minuteKey &&
          (n.days.length === 0 || n.days.includes(dayOfWeek))
      );
      if (dueNotif) {
        setNotifications((prev) =>
          prev.map((n) =>
            n.id === dueNotif.id
              ? {
                  ...n,
                  lastSentKey: minuteKey,
                  enabled: n.days.length === 0 ? false : n.enabled,
                }
              : n
          )
        );
        void dispatchNotification(dueNotif.title, dueNotif.body);
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [alarms, notifications, ringingAlarm, snoozeTarget, triggerAlarm, dispatchNotification]);

  const handleSaveAlarm = (saved: Alarm) => {
    setAlarms((prev) => {
      const exists = prev.some((a) => a.id === saved.id);
      const next = exists ? prev.map((a) => (a.id === saved.id ? saved : a)) : [...prev, saved];
      return next.sort((a, b) => a.time.localeCompare(b.time));
    });
    setModalOpen(false);
    setEditingAlarm(null);
    setModalFocusSound(false);
  };

  const handleToggleAlarm = (id: string) => {
    setAlarms((prev) => prev.map((a) => (a.id === id ? { ...a, enabled: !a.enabled } : a)));
  };

  const handleDeleteAlarm = (id: string) => {
    setAlarms((prev) => prev.filter((a) => a.id !== id));
  };

  const handleAddSound = async (sound: SoundItem, blob?: Blob) => {
    if (blob) {
      await saveAudioBlob(sound.id, blob);
    }
    setCustomSounds((prev) => [sound, ...prev]);
  };

  const handleDeleteSound = async (id: string) => {
    soundEngine.stop();
    await deleteAudioBlob(id);
    setCustomSounds((prev) => prev.filter((s) => s.id !== id));
    setAlarms((prev) =>
      prev.map((a) => (a.soundId === id ? { ...a, soundId: PRESET_SOUNDS[0].id } : a))
    );
  };

  const handleApplySoundToAlarm = (soundId: string, alarmId: string) => {
    setAlarms((prev) => prev.map((a) => (a.id === alarmId ? { ...a, soundId } : a)));
  };

  const handleUpdateSoundDuration = async (soundId: string, durationSec: number) => {
    const clamped = Math.max(5, Math.round(durationSec));
    const target = allSounds.find((s) => s.id === soundId);
    if (!target) return;

    if (target.source === 'preset') {
      setPresetDurations((prev) => ({ ...prev, [soundId]: clamped }));
      await soundEngine.rebuildSoundWithDuration(target, clamped);
    } else {
      setCustomSounds((prev) =>
        prev.map((s) =>
          s.id === soundId
            ? {
                ...s,
                durationSec: clamped,
                blueprint: s.blueprint ? { ...s.blueprint, durationSec: clamped } : undefined,
              }
            : s
        )
      );
      if (target.blueprint) {
        await soundEngine.rebuildSoundWithDuration(target, clamped);
      } else {
        soundEngine.invalidateCache(soundId);
      }
    }
  };

  const handleStartSleepSession = () => {
    const startIso = new Date().toISOString();
    localStorage.setItem(STORAGE_KEYS.activeSleepStart, startIso);
    setActiveSleepStart(startIso);
  };

  const handleEndSleepSession = (quality: 1 | 2 | 3 | 4 | 5) => {
    if (!activeSleepStart) return;
    const startDate = new Date(activeSleepStart);
    const endDate = new Date();
    const diffMins = Math.max(15, Math.round((endDate.getTime() - startDate.getTime()) / 60000));
    const dateStr = `${endDate.getFullYear()}-${String(endDate.getMonth() + 1).padStart(2, '0')}-${String(
      endDate.getDate()
    ).padStart(2, '0')}`;
    const bedtime = `${String(startDate.getHours()).padStart(2, '0')}:${String(
      startDate.getMinutes()
    ).padStart(2, '0')}`;
    const wakeTime = `${String(endDate.getHours()).padStart(2, '0')}:${String(
      endDate.getMinutes()
    ).padStart(2, '0')}`;

    setSleepLogs((prev) => [
      {
        id: `sleep-${Date.now()}`,
        date: dateStr,
        bedtime,
        wakeTime,
        durationMinutes: diffMins,
        quality,
        notes: 'Registrado con Modo Dormir',
      },
      ...prev,
    ]);
    localStorage.removeItem(STORAGE_KEYS.activeSleepStart);
    setActiveSleepStart(null);
  };

  const logWakeFromAlarmIfActive = () => {
    if (activeSleepStart) {
      handleEndSleepSession(4);
    }
  };

  const handleRequestNotifPermission = async () => {
    if (!('Notification' in window)) return;
    const res = await Notification.requestPermission();
    setNotifPermission(res);
  };

  const nextAlarmInfo = useMemo(() => getNextAlarmInfo(alarms, now), [alarms, now]);
  const timeString = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const secondsString = String(now.getSeconds()).padStart(2, '0');
  const dateLabel = now.toLocaleDateString('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  const navItems: { id: AppSection; label: string; icon: React.ReactNode }[] = [
    { id: 'alarms', label: 'Alarmas', icon: <AlarmClock className="h-5 w-5" /> },
    { id: 'sounds', label: 'Sonidos', icon: <Music className="h-5 w-5" /> },
    { id: 'sleep', label: 'Sueño', icon: <Moon className="h-5 w-5" /> },
    { id: 'notifications', label: 'Avisos', icon: <Bell className="h-5 w-5" /> },
  ];

  return (
    <div className="min-h-screen bg-[#F6F6F4] text-[#111113] transition-colors dark:bg-[#0B0B0C] dark:text-[#F2F2F0]">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 border-b border-neutral-200 bg-[#F6F6F4]/90 backdrop-blur-md dark:border-neutral-800 dark:bg-[#0B0B0C]/90">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-2.5 sm:gap-8 sm:px-6 sm:py-3.5">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setSection('alarms')}
            className="font-display text-xl font-bold tracking-tight whitespace-nowrap shrink-0"
          >
            Noctis
          </button>

          {/* Zone 2: 4 single-line text nav links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
            {navItems.map((item) => {
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`py-1 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'text-neutral-950 underline decoration-2 underline-offset-8 dark:text-white'
                      : 'text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary CTA */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => {
                setEditingAlarm(null);
                setModalFocusSound(false);
                setModalOpen(true);
              }}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-neutral-900 px-4 py-2 text-xs font-medium text-white transition hover:bg-neutral-800 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-200 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Nueva alarma</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-6xl px-4 pb-24 pt-6 sm:px-6 md:pb-12">
        {/* Workspace Utility Row (Theme Toggle & PWA Install) */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 pb-4 dark:border-neutral-800/80">
          <p className="text-xs capitalize text-neutral-500 dark:text-neutral-400">
            {dateLabel} · {alarms.filter((a) => a.enabled).length} alarmas activas
          </p>

          <div className="flex items-center gap-2.5">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => setIsDark(!isDark)}
              aria-label={isDark ? 'Cambiar a modo blanco mate' : 'Cambiar a modo oscuro'}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-neutral-300 bg-white px-3 text-xs font-medium text-neutral-800 transition hover:bg-neutral-100 dark:border-neutral-700 dark:bg-[#161618] dark:text-neutral-200 dark:hover:bg-neutral-800 whitespace-nowrap shrink-0"
            >
              {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              <span>{isDark ? 'Blanco mate' : 'Modo oscuro'}</span>
            </button>
          </div>
        </div>

        {/* Section 1: Alarms */}
        {section === 'alarms' && (
          <div className="space-y-8">
            {/* Hero Clock Anchor */}
            <section className="grid gap-6 rounded-2xl border border-neutral-200 bg-white p-6 sm:p-8 dark:border-neutral-800 dark:bg-[#131316] lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-7">
                <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                  Hora actual del sistema
                </p>
                <div className="mt-2 flex items-baseline gap-2.5">
                  <span className="font-mono text-5xl font-semibold tracking-tight sm:text-7xl tabular-nums">
                    {timeString}
                  </span>
                  <span className="font-mono text-xl text-neutral-400 dark:text-neutral-500 sm:text-2xl tabular-nums">
                    {secondsString}
                  </span>
                </div>
                <p className="mt-3 text-sm text-neutral-600 dark:text-neutral-400">
                  {nextAlarmInfo
                    ? `Próxima alarma: ${nextAlarmInfo.alarm.label} a las ${nextAlarmInfo.alarm.time} (${nextAlarmInfo.diffText})`
                    : 'No hay alarmas activas programadas'}
                </p>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row lg:col-span-5 lg:justify-end">
                {alarms[0] && (
                  <button
                    type="button"
                    onClick={() => void triggerAlarm(alarms[0])}
                    className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-neutral-300 bg-[#F9F9F8] px-5 text-xs font-semibold text-neutral-900 transition hover:bg-neutral-200 dark:border-neutral-700 dark:bg-[#1C1C20] dark:text-white dark:hover:bg-neutral-800 whitespace-nowrap"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>Probar alarma ahora</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSection('sounds')}
                  className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-neutral-900 px-5 text-xs font-semibold text-white transition hover:bg-neutral-800 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-200 whitespace-nowrap"
                >
                  <Music className="h-3.5 w-3.5" />
                  <span>Crear sonido con IA</span>
                </button>
              </div>
            </section>

            {/* Alarms Grid */}
            {alarms.length === 0 ? (
              <div className="rounded-2xl border border-neutral-200 bg-white p-12 text-center dark:border-neutral-800 dark:bg-[#131316]">
                <p className="text-sm text-neutral-600 dark:text-neutral-400">
                  Aún no has creado ninguna alarma.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setEditingAlarm(null);
                    setModalFocusSound(false);
                    setModalOpen(true);
                  }}
                  className="mt-4 min-h-[42px] rounded-xl bg-neutral-900 px-5 text-xs font-medium text-white dark:bg-neutral-100 dark:text-neutral-900"
                >
                  Crear primera alarma
                </button>
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {alarms.map((alarm) => {
                  const sound = allSounds.find((s) => s.id === alarm.soundId);
                  const daysText =
                    alarm.days.length === 0
                      ? 'Una vez'
                      : alarm.days.length === 7
                      ? 'Todos los días'
                      : [1, 2, 3, 4, 5, 6, 0]
                          .filter((d) => alarm.days.includes(d))
                          .map((d) => DAY_SHORT[d])
                          .join(' ');

                  return (
                    <article
                      key={alarm.id}
                      className={`flex flex-col justify-between rounded-2xl border p-6 transition ${
                        alarm.enabled
                          ? 'border-neutral-300 bg-white dark:border-neutral-700 dark:bg-[#141417]'
                          : 'border-neutral-200 bg-white/60 opacity-75 dark:border-neutral-800/80 dark:bg-[#111113]'
                      }`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <span className="font-mono text-4xl font-semibold tracking-tight tabular-nums">
                              {alarm.time}
                            </span>
                            <h3 className="mt-1.5 text-base font-semibold">{alarm.label}</h3>
                          </div>

                          <button
                            type="button"
                            role="switch"
                            aria-checked={alarm.enabled}
                            aria-label={`Activar o desactivar ${alarm.label}`}
                            onClick={() => handleToggleAlarm(alarm.id)}
                            className={`relative mt-1 inline-flex h-7 w-12 shrink-0 items-center rounded-full transition ${
                              alarm.enabled
                                ? 'bg-neutral-900 dark:bg-neutral-100'
                                : 'bg-neutral-300 dark:bg-neutral-700'
                            }`}
                          >
                            <span
                              className={`inline-block h-5 w-5 transform rounded-full transition ${
                                alarm.enabled
                                  ? 'translate-x-6 bg-white dark:bg-neutral-900'
                                  : 'translate-x-1 bg-white dark:bg-neutral-300'
                              }`}
                            />
                          </button>
                        </div>

                        <p className="mt-3 text-xs text-neutral-500 dark:text-neutral-400">
                          {daysText} · {ALARM_TYPE_LABEL[alarm.type]}
                        </p>
                        <p className="mt-1 truncate text-xs text-neutral-600 dark:text-neutral-300">
                          Audio: {sound?.name ?? 'Predeterminado'} · Vol.{' '}
                          <span className="font-mono tabular-nums">{alarm.volume}%</span>
                        </p>
                      </div>

                      <div className="mt-6 flex items-center justify-between gap-2 border-t border-neutral-200 pt-4 dark:border-neutral-800">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void triggerAlarm(alarm)}
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-neutral-200 px-2.5 text-xs font-medium transition hover:bg-neutral-100 dark:border-neutral-800 dark:hover:bg-neutral-800"
                          >
                            <Play className="h-3 w-3 fill-current" />
                            <span>Probar</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingAlarm(alarm);
                              setModalFocusSound(true);
                              setModalOpen(true);
                            }}
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-neutral-200 px-2.5 text-xs font-medium transition hover:bg-neutral-100 dark:border-neutral-800 dark:hover:bg-neutral-800"
                          >
                            <Sliders className="h-3 w-3" />
                            <span>Sonido</span>
                          </button>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingAlarm(alarm);
                              setModalFocusSound(false);
                              setModalOpen(true);
                            }}
                            className="min-h-[36px] rounded-lg px-2.5 text-xs font-medium text-neutral-600 transition hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white"
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteAlarm(alarm.id)}
                            aria-label={`Eliminar alarma ${alarm.label}`}
                            className="flex h-9 w-9 items-center justify-center rounded-lg text-neutral-500 transition hover:bg-neutral-100 hover:text-red-600 dark:hover:bg-neutral-800 dark:hover:text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Section 2: Sounds & AI Studio */}
        {section === 'sounds' && (
          <SoundStudioView
            sounds={allSounds}
            alarms={alarms}
            onAddSound={handleAddSound}
            onDeleteSound={handleDeleteSound}
            onUpdateSoundDuration={handleUpdateSoundDuration}
            onApplySoundToAlarm={handleApplySoundToAlarm}
          />
        )}

        {/* Section 3: Sleep Tracking & Weekly Stats */}
        {section === 'sleep' && (
          <SleepTrackerView
            logs={sleepLogs}
            sleepGoalHours={sleepGoalHours}
            sounds={allSounds}
            activeSleepStart={activeSleepStart}
            onChangeGoal={setSleepGoalHours}
            onStartSleepSession={handleStartSleepSession}
            onEndSleepSession={handleEndSleepSession}
            onAddLog={(newLog) => setSleepLogs((prev) => [newLog, ...prev])}
            onDeleteLog={(id) => setSleepLogs((prev) => prev.filter((l) => l.id !== id))}
          />
        )}

        {/* Section 4: Custom Push Notifications */}
        {section === 'notifications' && (
          <PushNotificationsView
            notifications={notifications}
            permission={notifPermission}
            onRequestPermission={handleRequestNotifPermission}
            onAddNotification={(n) => setNotifications((prev) => [n, ...prev])}
            onToggleNotification={(id) =>
              setNotifications((prev) =>
                prev.map((n) => (n.id === id ? { ...n, enabled: !n.enabled } : n))
              )
            }
            onDeleteNotification={(id) =>
              setNotifications((prev) => prev.filter((n) => n.id !== id))
            }
            onTriggerTestNotification={dispatchNotification}
          />
        )}
      </main>

      {/* Mobile Bottom Tab Bar */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 grid h-16 pb-safe grid-cols-4 border-t border-neutral-200 bg-[#F6F6F4]/95 backdrop-blur-md dark:border-neutral-800 dark:bg-[#0B0B0C]/95 md:hidden">
        {navItems.map((item) => {
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition ${
                active ? 'text-neutral-950 dark:text-white' : 'text-neutral-500 dark:text-neutral-500'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* In-app Push Toast */}
      {inAppToast && (
        <div className="fixed right-4 top-16 z-40 w-80 rounded-2xl border border-neutral-300 bg-white p-4 shadow-2xl dark:border-neutral-700 dark:bg-[#161619]">
          <p className="text-xs font-semibold">{inAppToast.title}</p>
          <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">{inAppToast.body}</p>
        </div>
      )}

      <OfflineIndicator />

      {/* Alarm & Sound Modal */}
      {modalOpen && (
        <AlarmModal
          alarm={editingAlarm}
          sounds={allSounds}
          focusSoundTab={modalFocusSound}
          onSave={handleSaveAlarm}
          onClose={() => {
            setModalOpen(false);
            setEditingAlarm(null);
            setModalFocusSound(false);
          }}
          onOpenSoundStudio={() => setSection('sounds')}
          onUpdateSoundDuration={handleUpdateSoundDuration}
        />
      )}

      {/* Ringing & Post-Alarm Check-in Flow */}
      {ringingAlarm && (
        <RingingOverlay
          alarm={ringingAlarm}
          sound={allSounds.find((s) => s.id === ringingAlarm.soundId)}
          phase={ringPhase}
          onStopAndAsk={() => {
            soundEngine.stop();
            setRingPhase('feedback');
          }}
          onSnooze={() => {
            soundEngine.stop();
            setSnoozeTarget({
              alarmId: ringingAlarm.id,
              triggerAtMs: Date.now() + ringingAlarm.snoozeMin * 60 * 1000,
            });
            setRingingAlarm(null);
          }}
          onNeedsAdjustment={() => {
            const target = ringingAlarm;
            logWakeFromAlarmIfActive();
            setRingingAlarm(null);
            setEditingAlarm(target);
            setModalFocusSound(true);
            setModalOpen(true);
          }}
          onConfirmGoodMorning={() => {
            logWakeFromAlarmIfActive();
            setRingPhase('goodmorning');
          }}
          onCloseGoodMorning={() => {
            setRingingAlarm(null);
          }}
        />
      )}
    </div>
  );
}
