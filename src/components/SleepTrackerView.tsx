import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Moon, Plus, Trash2, Volume2, X } from 'lucide-react';
import type { SleepLog, SoundItem } from '../types';
import { soundEngine } from '../lib/audioEngine';

interface SleepTrackerViewProps {
  logs: SleepLog[];
  sleepGoalHours: number;
  sounds: SoundItem[];
  activeSleepStart: string | null;
  onChangeGoal: (hours: number) => void;
  onStartSleepSession: () => void;
  onEndSleepSession: (quality: 1 | 2 | 3 | 4 | 5) => void;
  onAddLog: (log: SleepLog) => void;
  onDeleteLog: (id: string) => void;
}

function getWeekDates(weekOffset: number): { dateStr: string; dayLabel: string; shortDate: string }[] {
  const now = new Date();
  const currentDay = now.getDay(); // 0=Dom .. 6=Sab
  const diffToMonday = currentDay === 0 ? -6 : 1 - currentDay;
  const monday = new Date(now);
  monday.setDate(now.getDate() + diffToMonday + weekOffset * 7);

  const dayNames = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  const result = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    result.push({
      dateStr: `${yyyy}-${mm}-${dd}`,
      dayLabel: dayNames[i],
      shortDate: `${dd}/${mm}`,
    });
  }
  return result;
}

function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

function computeMinutesBetween(bedtime: string, wakeTime: string): number {
  const [bh, bm] = bedtime.split(':').map(Number);
  const [wh, wm] = wakeTime.split(':').map(Number);
  const bedMins = bh * 60 + bm;
  let wakeMins = wh * 60 + wm;
  if (wakeMins <= bedMins) {
    wakeMins += 24 * 60;
  }
  return wakeMins - bedMins;
}

export const SleepTrackerView: React.FC<SleepTrackerViewProps> = ({
  logs,
  sleepGoalHours,
  sounds,
  activeSleepStart,
  onChangeGoal,
  onStartSleepSession,
  onEndSleepSession,
  onAddLog,
  onDeleteLog,
}) => {
  const [weekOffset, setWeekOffset] = useState(0);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [endQuality, setEndQuality] = useState<1 | 2 | 3 | 4 | 5>(4);
  const [ambientPlaying, setAmbientPlaying] = useState(false);
  const [ambientSoundId, setAmbientSoundId] = useState<string>(sounds[1]?.id ?? sounds[0]?.id ?? '');

  // Manual entry form
  const todayStr = new Date().toISOString().slice(0, 10);
  const [formDate, setFormDate] = useState(todayStr);
  const [formBedtime, setFormBedtime] = useState('23:15');
  const [formWakeTime, setFormWakeTime] = useState('07:15');
  const [formQuality, setFormQuality] = useState<1 | 2 | 3 | 4 | 5>(4);
  const [formNotes, setFormNotes] = useState('');

  const weekDays = useMemo(() => getWeekDates(weekOffset), [weekOffset]);

  const weekData = useMemo(() => {
    return weekDays.map((wd) => {
      const dayLogs = logs.filter((l) => l.date === wd.dateStr);
      const totalMins = dayLogs.reduce((acc, item) => acc + item.durationMinutes, 0);
      const avgQuality =
        dayLogs.length > 0 ? dayLogs.reduce((acc, item) => acc + item.quality, 0) / dayLogs.length : 0;
      return {
        ...wd,
        hours: Number((totalMins / 60).toFixed(2)),
        totalMins,
        avgQuality,
        logs: dayLogs,
      };
    });
  }, [weekDays, logs]);

  const stats = useMemo(() => {
    const loggedDays = weekData.filter((d) => d.totalMins > 0);
    const totalMinutes = loggedDays.reduce((acc, d) => acc + d.totalMins, 0);
    const avgMinutes = loggedDays.length > 0 ? totalMinutes / loggedDays.length : 0;
    const avgQuality =
      loggedDays.length > 0
        ? loggedDays.reduce((acc, d) => acc + d.avgQuality, 0) / loggedDays.length
        : 0;
    const goalMinutes = sleepGoalHours * 60;
    const deltaWeek = loggedDays.reduce((acc, d) => acc + (d.totalMins - goalMinutes), 0);
    const consistency =
      loggedDays.length > 0
        ? Math.round((loggedDays.filter((d) => d.totalMins >= goalMinutes - 45).length / 7) * 100)
        : 0;

    return {
      loggedCount: loggedDays.length,
      avgMinutes,
      avgQuality,
      deltaWeek,
      consistency,
    };
  }, [weekData, sleepGoalHours]);

  const activeDayDetail =
    weekData.find((d) => d.dateStr === selectedDate) ??
    [...weekData].reverse().find((d) => d.totalMins > 0) ??
    weekData[6];

  const handleToggleAmbient = async () => {
    if (ambientPlaying) {
      soundEngine.stop();
      setAmbientPlaying(false);
      return;
    }
    const target = sounds.find((s) => s.id === ambientSoundId) ?? sounds[0];
    if (!target) return;
    setAmbientPlaying(true);
    await soundEngine.playSound(target, { volume: 65, alarmType: 'suave', fadeInSec: 1.5, loop: true });
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const durationMinutes = computeMinutesBetween(formBedtime, formWakeTime);
    onAddLog({
      id: `sleep-${Date.now()}`,
      date: formDate,
      bedtime: formBedtime,
      wakeTime: formWakeTime,
      durationMinutes,
      quality: formQuality,
      notes: formNotes.trim() || undefined,
    });
    setShowAddModal(false);
    setFormNotes('');
  };

  const maxChartHours = Math.max(10, sleepGoalHours + 2, ...weekData.map((d) => Math.ceil(d.hours)));

  return (
    <div className="space-y-8">
      {/* Sleep Session Bar + Action Header */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#131316]">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-neutral-200 bg-[#F6F6F4] dark:border-neutral-700 dark:bg-[#1C1C20]">
            <Moon className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-lg font-semibold tracking-tight">
              {activeSleepStart ? 'Sesión de sueño en curso' : 'Seguimiento nocturno'}
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              {activeSleepStart
                ? `Iniciado a las ${new Date(activeSleepStart).toLocaleTimeString('es-ES', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })} · Registra tu despertar al terminar`
                : 'Inicia el modo dormir o registra noches manualmente para analizar tu semana'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {activeSleepStart ? (
            <>
              <select
                value={endQuality}
                onChange={(e) => setEndQuality(Number(e.target.value) as 1 | 2 | 3 | 4 | 5)}
                aria-label="Calidad de sueño"
                className="min-h-[42px] rounded-xl border border-neutral-300 bg-white px-3 text-xs font-medium dark:border-neutral-700 dark:bg-[#1C1C20]"
              >
                <option value={5}>Calidad 5/5</option>
                <option value={4}>Calidad 4/5</option>
                <option value={3}>Calidad 3/5</option>
                <option value={2}>Calidad 2/5</option>
                <option value={1}>Calidad 1/5</option>
              </select>
              <button
                type="button"
                onClick={() => {
                  soundEngine.stop();
                  setAmbientPlaying(false);
                  onEndSleepSession(endQuality);
                }}
                className="min-h-[42px] rounded-xl bg-neutral-900 px-5 text-xs font-semibold text-white transition hover:bg-neutral-800 dark:bg-neutral-100 dark:text-neutral-900"
              >
                Finalizar y guardar noche
              </button>
            </>
          ) : (
            <>
              <div className="flex items-center gap-1.5">
                <select
                  value={ambientSoundId}
                  onChange={(e) => setAmbientSoundId(e.target.value)}
                  aria-label="Sonido ambiental nocturno"
                  className="min-h-[42px] max-w-[160px] truncate rounded-xl border border-neutral-200 bg-[#F9F9F8] px-3 text-xs dark:border-neutral-700 dark:bg-[#1A1A1E]"
                >
                  {sounds.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => void handleToggleAmbient()}
                  title="Reproducir ambiente suave para dormir"
                  className={`flex h-[42px] w-[42px] items-center justify-center rounded-xl border transition ${
                    ambientPlaying
                      ? 'border-neutral-900 bg-neutral-900 text-white dark:border-neutral-100 dark:bg-neutral-100 dark:text-neutral-900'
                      : 'border-neutral-300 bg-white text-neutral-700 dark:border-neutral-700 dark:bg-[#1C1C20] dark:text-neutral-300'
                  }`}
                >
                  <Volume2 className="h-4 w-4" />
                </button>
              </div>
              <button
                type="button"
                onClick={onStartSleepSession}
                className="min-h-[42px] rounded-xl border border-neutral-300 bg-white px-4 text-xs font-medium text-neutral-900 transition hover:bg-neutral-100 dark:border-neutral-700 dark:bg-[#1C1C20] dark:text-white dark:hover:bg-neutral-800 whitespace-nowrap"
              >
                Iniciar modo dormir
              </button>
              <button
                type="button"
                onClick={() => setShowAddModal(true)}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-neutral-900 px-4 text-xs font-medium text-white transition hover:bg-neutral-800 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-200 whitespace-nowrap"
              >
                <Plus className="h-4 w-4" />
                <span>Registrar noche</span>
              </button>
            </>
          )}
        </div>
      </section>

      {/* Weekly KPI Strip */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#131316]">
          <p className="text-xs text-neutral-500 dark:text-neutral-400">Promedio semanal</p>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-tight tabular-nums">
            {stats.loggedCount > 0 ? formatDuration(stats.avgMinutes) : '—'}
          </p>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            {stats.loggedCount} de 7 noches registradas
          </p>
        </div>

        <div className="rounded-2xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#131316]">
          <p className="text-xs text-neutral-500 dark:text-neutral-400">Calidad media</p>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-tight tabular-nums">
            {stats.loggedCount > 0 ? `${stats.avgQuality.toFixed(1)} / 5` : '—'}
          </p>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            Valoración subjetiva al despertar
          </p>
        </div>

        <div className="rounded-2xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#131316]">
          <p className="text-xs text-neutral-500 dark:text-neutral-400">Consistencia</p>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-tight tabular-nums">
            {stats.consistency}%
          </p>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            Noches dentro de tu objetivo
          </p>
        </div>

        <div className="rounded-2xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#131316]">
          <div className="flex items-center justify-between">
            <p className="text-xs text-neutral-500 dark:text-neutral-400">Balance vs objetivo</p>
            <select
              value={sleepGoalHours}
              onChange={(e) => onChangeGoal(Number(e.target.value))}
              aria-label="Objetivo diario de sueño"
              className="rounded border border-neutral-200 bg-transparent px-1.5 py-0.5 font-mono text-[11px] dark:border-neutral-700"
            >
              {[6.5, 7, 7.5, 8, 8.5, 9].map((h) => (
                <option key={h} value={h} className="dark:bg-[#131316]">
                  {h}h
                </option>
              ))}
            </select>
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-tight tabular-nums">
            {stats.loggedCount > 0
              ? `${stats.deltaWeek >= 0 ? '+' : '-'}${formatDuration(Math.abs(stats.deltaWeek))}`
              : '—'}
          </p>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            Meta diaria de <span className="font-mono tabular-nums">{sleepGoalHours}h</span>
          </p>
        </div>
      </section>

      {/* Weekly Chart + Day Breakdown */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#131316] lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="font-display text-lg font-semibold tracking-tight">Estadísticas semanales</h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                {weekDays[0].shortDate} — {weekDays[6].shortDate} · Horas dormidas por noche
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setWeekOffset((w) => w - 1)}
                aria-label="Semana anterior"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-200 transition hover:bg-neutral-100 dark:border-neutral-800 dark:hover:bg-neutral-800"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setWeekOffset(0)}
                className="h-9 rounded-lg border border-neutral-200 px-3 text-xs font-medium transition hover:bg-neutral-100 dark:border-neutral-800 dark:hover:bg-neutral-800"
              >
                Hoy
              </button>
              <button
                type="button"
                onClick={() => setWeekOffset((w) => Math.min(0, w + 1))}
                disabled={weekOffset === 0}
                aria-label="Semana siguiente"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-200 transition hover:bg-neutral-100 disabled:opacity-40 dark:border-neutral-800 dark:hover:bg-neutral-800"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Crisp SVG Bar Chart */}
          <div className="mt-6">
            <div className="relative h-60 w-full">
              {/* Goal dashed line */}
              <div
                className="pointer-events-none absolute left-0 right-0 border-t border-dashed border-neutral-400/70 dark:border-neutral-600"
                style={{ bottom: `${(sleepGoalHours / maxChartHours) * 100}%` }}
              >
                <span className="absolute -top-5 right-0 font-mono text-[10px] text-neutral-500 dark:text-neutral-400 tabular-nums">
                  Meta {sleepGoalHours}h
                </span>
              </div>

              <div className="grid h-full grid-cols-7 items-end gap-1.5 pt-4 sm:gap-3">
                {weekData.map((day) => {
                  const pct = Math.min(100, (day.hours / maxChartHours) * 100);
                  const isSelected = activeDayDetail?.dateStr === day.dateStr;
                  const metGoal = day.hours >= sleepGoalHours;
                  return (
                    <button
                      key={day.dateStr}
                      type="button"
                      onClick={() => setSelectedDate(day.dateStr)}
                      className="group flex h-full flex-col items-center justify-end gap-2 focus:outline-none"
                    >
                      <span className="font-mono text-[11px] text-neutral-500 transition group-hover:text-neutral-900 dark:text-neutral-400 dark:group-hover:text-white tabular-nums">
                        {day.hours > 0 ? `${day.hours.toFixed(1)}h` : '—'}
                      </span>
                      <div className="flex h-40 w-full items-end justify-center">
                        <div
                          className={`w-full max-w-[44px] rounded-t-xl transition-all ${
                            day.hours === 0
                              ? 'h-1.5 bg-neutral-200 dark:bg-neutral-800'
                              : isSelected
                              ? 'bg-neutral-900 dark:bg-white'
                              : metGoal
                              ? 'bg-neutral-700 hover:bg-neutral-900 dark:bg-neutral-300 dark:hover:bg-white'
                              : 'bg-neutral-400 hover:bg-neutral-700 dark:bg-neutral-600 dark:hover:bg-neutral-300'
                          }`}
                          style={day.hours > 0 ? { height: `${Math.max(8, pct)}%` } : undefined}
                        />
                      </div>
                      <span
                        className={`text-xs font-medium ${
                          isSelected
                            ? 'text-neutral-900 underline underline-offset-4 dark:text-white'
                            : 'text-neutral-500 dark:text-neutral-400'
                        }`}
                      >
                        {day.dayLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Selected Day Inspection */}
        <section className="flex flex-col justify-between rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#131316] lg:col-span-4">
          <div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">Detalle del día</p>
            <h3 className="mt-1 font-display text-lg font-semibold">
              {activeDayDetail.dayLabel} · {activeDayDetail.shortDate}
            </h3>

            {activeDayDetail.logs.length === 0 ? (
              <p className="mt-6 text-sm text-neutral-500 dark:text-neutral-400">
                Sin registro de sueño para esta fecha. Pulsa "Registrar noche" para añadirlo.
              </p>
            ) : (
              <div className="mt-5 space-y-4">
                {activeDayDetail.logs.map((log) => (
                  <div
                    key={log.id}
                    className="rounded-xl border border-neutral-200 bg-[#F9F9F8] p-4 dark:border-neutral-800 dark:bg-[#1A1A1E]"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xl font-semibold tabular-nums">
                        {formatDuration(log.durationMinutes)}
                      </span>
                      <span className="font-mono text-xs text-neutral-500 dark:text-neutral-400 tabular-nums">
                        Calidad {log.quality}/5
                      </span>
                    </div>
                    <p className="mt-1.5 font-mono text-xs text-neutral-600 dark:text-neutral-400 tabular-nums">
                      Acostado {log.bedtime} · Despertar {log.wakeTime}
                    </p>
                    {log.notes && (
                      <p className="mt-2 text-xs text-neutral-600 dark:text-neutral-300">{log.notes}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <p className="mt-6 text-xs text-neutral-500 dark:text-neutral-400">
            Haz clic en cualquier barra para inspeccionar su horario y calidad.
          </p>
        </section>
      </div>

      {/* History Log Table */}
      <section className="overflow-hidden rounded-2xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#131316]">
        <div className="border-b border-neutral-200 px-6 py-4 dark:border-neutral-800">
          <h3 className="font-display text-base font-semibold">Historial reciente</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-neutral-200 text-xs text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
                <th className="px-6 py-3 font-medium">Fecha</th>
                <th className="px-6 py-3 font-medium">Horario</th>
                <th className="px-6 py-3 font-medium">Duración</th>
                <th className="px-6 py-3 font-medium">Calidad</th>
                <th className="px-6 py-3 font-medium">Notas</th>
                <th className="px-6 py-3 text-right font-medium">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {logs.slice(0, 14).map((log) => (
                <tr key={log.id} className="hover:bg-neutral-50 dark:hover:bg-[#18181C]">
                  <td className="px-6 py-3.5 font-mono text-xs tabular-nums">{log.date}</td>
                  <td className="px-6 py-3.5 font-mono text-xs text-neutral-600 dark:text-neutral-400 tabular-nums">
                    {log.bedtime} — {log.wakeTime}
                  </td>
                  <td className="px-6 py-3.5 font-mono text-xs font-semibold tabular-nums">
                    {formatDuration(log.durationMinutes)}
                  </td>
                  <td className="px-6 py-3.5 font-mono text-xs tabular-nums">{log.quality} / 5</td>
                  <td className="max-w-xs truncate px-6 py-3.5 text-xs text-neutral-500 dark:text-neutral-400">
                    {log.notes || '—'}
                  </td>
                  <td className="px-6 py-3.5 text-right">
                    <button
                      type="button"
                      onClick={() => onDeleteLog(log.id)}
                      aria-label="Eliminar registro"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-200 hover:text-red-600 dark:hover:bg-neutral-800 dark:hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Manual Sleep Log Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-neutral-200 bg-[#F6F6F4] p-6 text-[#111113] shadow-2xl dark:border-neutral-800 dark:bg-[#131316] dark:text-[#F2F2F0]">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold">Registrar noche de sueño</h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-200 dark:hover:bg-neutral-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleManualSubmit} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400">
                  Fecha de despertar
                </label>
                <input
                  type="date"
                  value={formDate}
                  onChange={(e) => setFormDate(e.target.value)}
                  required
                  className="mt-1.5 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 font-mono text-sm dark:border-neutral-700 dark:bg-[#1C1C20]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400">
                    Hora al dormir
                  </label>
                  <input
                    type="time"
                    value={formBedtime}
                    onChange={(e) => setFormBedtime(e.target.value)}
                    required
                    className="mt-1.5 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 font-mono text-sm dark:border-neutral-700 dark:bg-[#1C1C20]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400">
                    Hora al despertar
                  </label>
                  <input
                    type="time"
                    value={formWakeTime}
                    onChange={(e) => setFormWakeTime(e.target.value)}
                    required
                    className="mt-1.5 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 font-mono text-sm dark:border-neutral-700 dark:bg-[#1C1C20]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400">
                  Calidad del descanso (1–5)
                </label>
                <div className="mt-1.5 grid grid-cols-5 gap-2">
                  {([1, 2, 3, 4, 5] as const).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setFormQuality(q)}
                      className={`min-h-[40px] rounded-xl border font-mono text-xs font-semibold transition ${
                        formQuality === q
                          ? 'border-neutral-900 bg-neutral-900 text-white dark:border-neutral-100 dark:bg-neutral-100 dark:text-neutral-900'
                          : 'border-neutral-300 bg-white dark:border-neutral-700 dark:bg-[#1C1C20]'
                      }`}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400">
                  Notas (opcional)
                </label>
                <input
                  type="text"
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Ej. Sonido de lluvia muy relajante"
                  className="mt-1.5 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm dark:border-neutral-700 dark:bg-[#1C1C20]"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="min-h-[42px] rounded-xl border border-neutral-300 px-4 text-xs font-medium dark:border-neutral-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="min-h-[42px] rounded-xl bg-neutral-900 px-5 text-xs font-semibold text-white dark:bg-neutral-100 dark:text-neutral-900"
                >
                  Guardar registro
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
