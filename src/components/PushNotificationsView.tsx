import React, { useState } from 'react';
import { Bell, BellRing, Plus, Send, Trash2 } from 'lucide-react';
import type { ScheduledPushNotification } from '../types';

interface PushNotificationsViewProps {
  notifications: ScheduledPushNotification[];
  permission: NotificationPermission | 'unsupported';
  onRequestPermission: () => Promise<void>;
  onAddNotification: (n: ScheduledPushNotification) => void;
  onToggleNotification: (id: string) => void;
  onDeleteNotification: (id: string) => void;
  onTriggerTestNotification: (title: string, body: string) => Promise<void>;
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

export const PushNotificationsView: React.FC<PushNotificationsViewProps> = ({
  notifications,
  permission,
  onRequestPermission,
  onAddNotification,
  onToggleNotification,
  onDeleteNotification,
  onTriggerTestNotification,
}) => {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [time, setTime] = useState('22:00');
  const [days, setDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [category, setCategory] = useState<ScheduledPushNotification['category']>('personalizada');
  const [feedback, setFeedback] = useState<string | null>(null);

  const toggleDay = (d: number) => {
    setDays((prev) => (prev.includes(d) ? prev.filter((item) => item !== d) : [...prev, d]));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onAddNotification({
      id: `notif-${Date.now()}`,
      title: title.trim(),
      body: body.trim() || 'Recordatorio programado en Noctis.',
      time,
      days,
      category,
      enabled: true,
    });
    setTitle('');
    setBody('');
    setFeedback('Notificación programada correctamente.');
    setTimeout(() => setFeedback(null), 2500);
  };

  const handleTest = async (nTitle: string, nBody: string) => {
    await onTriggerTestNotification(nTitle, nBody);
    setFeedback('Notificación push enviada.');
    setTimeout(() => setFeedback(null), 2500);
  };

  const permissionLabel =
    permission === 'granted'
      ? 'Permiso concedido · Push activo'
      : permission === 'denied'
      ? 'Permiso bloqueado en navegador (se mostrará aviso en app)'
      : permission === 'unsupported'
      ? 'Notificaciones nativas no soportadas en este navegador'
      : 'Permiso pendiente de activar';

  return (
    <div className="space-y-8">
      {/* Permission Status Banner */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#131316]">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-neutral-200 bg-[#F6F6F4] dark:border-neutral-700 dark:bg-[#1C1C20]">
            <BellRing className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-lg font-semibold tracking-tight">
              Notificaciones Push Personalizadas
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">{permissionLabel}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {permission !== 'granted' && permission !== 'unsupported' && (
            <button
              type="button"
              onClick={() => void onRequestPermission()}
              className="min-h-[42px] rounded-xl bg-neutral-900 px-4 text-xs font-medium text-white transition hover:bg-neutral-800 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-200"
            >
              Activar notificaciones push
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              void handleTest('Noctis · Prueba Push', 'Tus notificaciones personalizadas están funcionando.')
            }
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-neutral-300 bg-white px-4 text-xs font-medium text-neutral-900 transition hover:bg-neutral-100 dark:border-neutral-700 dark:bg-[#1C1C20] dark:text-white dark:hover:bg-neutral-800"
          >
            <Send className="h-3.5 w-3.5" />
            <span>Enviar prueba</span>
          </button>
        </div>
      </section>

      {feedback && (
        <div className="rounded-xl border border-neutral-300 bg-white px-4 py-3 text-xs font-medium text-neutral-800 dark:border-neutral-700 dark:bg-[#19191C] dark:text-neutral-200">
          {feedback}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Create Custom Push Notification */}
        <section className="rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#131316] lg:col-span-5">
          <h3 className="font-display text-base font-semibold">Programar nueva notificación</h3>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            Define título, mensaje y horario recurrente para tus rutinas.
          </p>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400">
                Título del aviso
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                placeholder="Ej. Desconexión nocturna"
                className="mt-1.5 w-full rounded-xl border border-neutral-300 bg-[#F9F9F8] px-3.5 py-2.5 text-sm dark:border-neutral-700 dark:bg-[#1A1A1E]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400">
                Mensaje personalizado
              </label>
              <textarea
                rows={2}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Ej. Apaga pantallas y activa tu sonido de río."
                className="mt-1.5 w-full rounded-xl border border-neutral-300 bg-[#F9F9F8] px-3.5 py-2.5 text-sm dark:border-neutral-700 dark:bg-[#1A1A1E]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400">
                  Hora
                </label>
                <input
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  required
                  className="mt-1.5 w-full rounded-xl border border-neutral-300 bg-[#F9F9F8] px-3.5 py-2.5 font-mono text-sm dark:border-neutral-700 dark:bg-[#1A1A1E]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400">
                  Categoría
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ScheduledPushNotification['category'])}
                  className="mt-1.5 w-full rounded-xl border border-neutral-300 bg-[#F9F9F8] px-3 py-2.5 text-sm dark:border-neutral-700 dark:bg-[#1A1A1E]"
                >
                  <option value="sueño">Sueño</option>
                  <option value="bienestar">Bienestar</option>
                  <option value="recordatorio">Recordatorio</option>
                  <option value="personalizada">Personalizada</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400">
                Días activos
              </label>
              <div className="mt-2 grid grid-cols-7 gap-1.5">
                {WEEK_DAYS.map((d) => {
                  const active = days.includes(d.value);
                  return (
                    <button
                      key={d.value}
                      type="button"
                      onClick={() => toggleDay(d.value)}
                      className={`min-h-[38px] rounded-lg border text-xs font-semibold transition ${
                        active
                          ? 'border-neutral-900 bg-neutral-900 text-white dark:border-neutral-100 dark:bg-neutral-100 dark:text-neutral-900'
                          : 'border-neutral-300 bg-[#F9F9F8] text-neutral-600 dark:border-neutral-700 dark:bg-[#1A1A1E] dark:text-neutral-400'
                      }`}
                    >
                      {d.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-neutral-900 text-sm font-medium text-white transition hover:bg-neutral-800 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-200"
            >
              <Plus className="h-4 w-4" />
              <span>Programar notificación</span>
            </button>
          </form>
        </section>

        {/* Scheduled Notifications List */}
        <section className="rounded-2xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#131316] lg:col-span-7">
          <div className="border-b border-neutral-200 px-6 py-4 dark:border-neutral-800">
            <h3 className="font-display text-base font-semibold">Notificaciones programadas</h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              {notifications.filter((n) => n.enabled).length} activas · Se disparan automáticamente a su hora
            </p>
          </div>

          {notifications.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-neutral-500 dark:text-neutral-400">
              No tienes notificaciones programadas. Crea una en el panel izquierdo.
            </div>
          ) : (
            <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {notifications.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-4 px-6 py-4 transition hover:bg-neutral-50 dark:hover:bg-[#18181C]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-3">
                      <span className="font-mono text-lg font-semibold tabular-nums">{item.time}</span>
                      <span className="truncate text-sm font-semibold">{item.title}</span>
                    </div>
                    <p className="mt-1 truncate text-xs text-neutral-600 dark:text-neutral-400">
                      {item.body}
                    </p>
                    <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-500">
                      {item.category} ·{' '}
                      {item.days.length === 7
                        ? 'Todos los días'
                        : item.days.length === 0
                        ? 'Una vez'
                        : item.days
                            .map((d) => WEEK_DAYS.find((w) => w.value === d)?.label)
                            .filter(Boolean)
                            .join(' ')}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleTest(item.title, item.body)}
                      title="Probar notificación ahora"
                      aria-label={`Probar ${item.title}`}
                      className="flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-200 text-neutral-600 transition hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-400 dark:hover:bg-neutral-800"
                    >
                      <Bell className="h-4 w-4" />
                    </button>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={item.enabled}
                      onClick={() => onToggleNotification(item.id)}
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition ${
                        item.enabled ? 'bg-neutral-900 dark:bg-neutral-100' : 'bg-neutral-300 dark:bg-neutral-700'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full transition ${
                          item.enabled
                            ? 'translate-x-6 bg-white dark:bg-neutral-900'
                            : 'translate-x-1 bg-white dark:bg-neutral-300'
                        }`}
                      />
                    </button>

                    <button
                      type="button"
                      onClick={() => onDeleteNotification(item.id)}
                      aria-label={`Eliminar ${item.title}`}
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-neutral-500 transition hover:bg-neutral-100 hover:text-red-600 dark:hover:bg-neutral-800 dark:hover:text-red-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
