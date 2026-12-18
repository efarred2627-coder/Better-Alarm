import React from 'react';
import { BellOff, Clock, Sliders, Sun } from 'lucide-react';
import type { Alarm, SoundItem } from '../types';

export type RingPhase = 'ringing' | 'feedback' | 'goodmorning';

interface RingingOverlayProps {
  alarm: Alarm;
  sound: SoundItem | undefined;
  phase: RingPhase;
  onStopAndAsk: () => void;
  onSnooze: () => void;
  onNeedsAdjustment: () => void;
  onConfirmGoodMorning: () => void;
  onCloseGoodMorning: () => void;
}

const ALARM_TYPE_NAMES: Record<Alarm['type'], string> = {
  progresiva: 'Despertar progresivo',
  suave: 'Pulso suave',
  intensa: 'Alarma intensa',
  vibracion_pulso: 'Pulso y vibración',
};

export const RingingOverlay: React.FC<RingingOverlayProps> = ({
  alarm,
  sound,
  phase,
  onStopAndAsk,
  onSnooze,
  onNeedsAdjustment,
  onConfirmGoodMorning,
  onCloseGoodMorning,
}) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md">
      {phase === 'ringing' && (
        <div className="w-full max-w-md rounded-3xl border border-neutral-800 bg-[#0E0E10] p-8 text-center text-[#F4F4F2] shadow-2xl">
          <p className="text-xs font-medium text-neutral-400">
            Alarma activa · {ALARM_TYPE_NAMES[alarm.type]}
          </p>

          <div className="my-8 flex flex-col items-center">
            <div className="relative flex h-36 w-36 items-center justify-center rounded-full border border-neutral-700 bg-[#151518]">
              <div className="absolute inset-0 animate-ping rounded-full border border-neutral-500/30 [animation-duration:2.2s]" />
              <span className="font-mono text-4xl font-semibold tracking-tight tabular-nums">
                {alarm.time}
              </span>
            </div>
            <h2 className="mt-6 font-display text-2xl font-semibold tracking-tight">{alarm.label}</h2>
            <p className="mt-1.5 text-sm text-neutral-400">
              {sound?.name ?? 'Sonido predeterminado'} · Volumen {alarm.volume}%
            </p>
          </div>

          <div className="space-y-3">
            <button
              type="button"
              onClick={onStopAndAsk}
              className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#F4F4F2] px-6 text-sm font-semibold text-[#0B0B0C] transition hover:bg-white"
            >
              <BellOff className="h-4 w-4" />
              <span>Detener alarma</span>
            </button>
            <button
              type="button"
              onClick={onSnooze}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-neutral-700 bg-[#17171A] px-6 text-sm font-medium text-neutral-200 transition hover:bg-neutral-800"
            >
              <Clock className="h-4 w-4" />
              <span>Posponer {alarm.snoozeMin} minutos</span>
            </button>
          </div>
        </div>
      )}

      {phase === 'feedback' && (
        <div className="w-full max-w-md rounded-3xl border border-neutral-200 bg-[#F6F6F4] p-7 text-[#111113] shadow-2xl dark:border-neutral-800 dark:bg-[#131316] dark:text-[#F2F2F0]">
          <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
            Revisión rápida · {alarm.time}
          </p>
          <h2 className="mt-2 font-display text-2xl font-semibold tracking-tight text-balance">
            ¿Sonido muy fuerte? ¿Algo que cambiar?
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
            Si el tono, el nivel de volumen o el tipo de alarma no se sintió cómodo, puedes ajustarlo ahora mismo.
          </p>

          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={onNeedsAdjustment}
              className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-neutral-300 bg-white px-4 text-sm font-semibold text-neutral-900 transition hover:bg-neutral-100 dark:border-neutral-700 dark:bg-[#1D1D21] dark:text-white dark:hover:bg-neutral-800"
            >
              <Sliders className="h-4 w-4" />
              <span>Sí, ajustar sonido</span>
            </button>
            <button
              type="button"
              onClick={onConfirmGoodMorning}
              className="flex min-h-[48px] items-center justify-center rounded-xl bg-neutral-900 px-4 text-sm font-semibold text-white transition hover:bg-neutral-800 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-200"
            >
              No, todo perfecto
            </button>
          </div>
        </div>
      )}

      {phase === 'goodmorning' && (
        <div className="w-full max-w-sm rounded-3xl border border-neutral-200 bg-[#F6F6F4] p-8 text-center text-[#111113] shadow-2xl dark:border-neutral-800 dark:bg-[#131316] dark:text-[#F2F2F0]">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-neutral-300 bg-white dark:border-neutral-700 dark:bg-[#1C1C20]">
            <Sun className="h-6 w-6" />
          </div>
          <h2 className="mt-5 font-display text-2xl font-semibold tracking-tight">¡Que tengas un buen día!</h2>
          <p className="mt-2 text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
            Alarma desactivada con normalidad. Tu despertar ha quedado registrado en tu historial de sueño.
          </p>
          <button
            type="button"
            onClick={onCloseGoodMorning}
            className="mt-6 min-h-[46px] w-full rounded-xl bg-neutral-900 text-sm font-semibold text-white transition hover:bg-neutral-800 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-200"
          >
            Comenzar el día
          </button>
        </div>
      )}
    </div>
  );
};
