import React, { useState } from 'react';
import { Check, Copy, Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showMobileGuide, setShowMobileGuide] = useState(false);
  const [copied, setCopied] = useState(false);

  if (isInstalled) {
    return null;
  }

  const isPrivatePreviewUrl =
    typeof window !== 'undefined' && window.location.hostname.startsWith('ais-dev-');

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore if clipboard restricted
    }
  };

  return (
    <>
      {isInstallable ? (
        <button
          type="button"
          onClick={() => void install()}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs font-medium text-neutral-900 transition hover:bg-neutral-100 dark:border-neutral-700 dark:bg-[#161618] dark:text-neutral-100 dark:hover:bg-neutral-800 whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5" />
          <span>{compact ? 'Instalar' : 'Instalar PWA'}</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setShowMobileGuide(true)}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs font-medium text-neutral-900 transition hover:bg-neutral-100 dark:border-neutral-700 dark:bg-[#161618] dark:text-neutral-100 dark:hover:bg-neutral-800 whitespace-nowrap shrink-0"
        >
          <Smartphone className="h-3.5 w-3.5" />
          <span>{isIOS ? 'Instalar en iOS' : 'Usar en móvil'}</span>
        </button>
      )}

      {showMobileGuide && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-3xl border border-neutral-200 bg-[#F6F6F4] p-6 pb-safe text-neutral-900 shadow-2xl sm:rounded-2xl dark:border-neutral-800 dark:bg-[#141416] dark:text-neutral-100">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold">Instalar Noctis en tu móvil</h3>
              <button
                type="button"
                onClick={() => setShowMobileGuide(false)}
                aria-label="Cerrar guía móvil"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-200 dark:hover:bg-neutral-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-sm text-neutral-600 dark:text-neutral-300">
              {isPrivatePreviewUrl && (
                <div className="rounded-xl border border-neutral-300 bg-neutral-100 p-3.5 dark:border-neutral-700 dark:bg-[#222227]">
                  <p className="text-xs font-semibold text-neutral-900 dark:text-white">
                    Importante antes de abrir en móvil
                  </p>
                  <p className="mt-1 text-xs leading-relaxed">
                    El enlace de vista previa del editor es privado. Pulsa <strong>Publicar</strong> (o <strong>Compartir</strong>) en AI Studio para obtener el enlace real accesible desde tu teléfono.
                  </p>
                </div>
              )}

              <div className="rounded-xl border border-neutral-200 bg-white p-3.5 dark:border-neutral-800 dark:bg-[#1B1B1F]">
                <p className="text-xs font-semibold text-neutral-900 dark:text-white">iPhone / iPad (Safari)</p>
                <p className="mt-1 text-xs leading-relaxed">
                  Abre el enlace publicado directamente en <strong>Safari</strong> (no desde WhatsApp/Instagram), pulsa <strong>Compartir</strong> abajo y elige <strong>Añadir a pantalla de inicio</strong>.
                </p>
              </div>

              <div className="rounded-xl border border-neutral-200 bg-white p-3.5 dark:border-neutral-800 dark:bg-[#1B1B1F]">
                <p className="text-xs font-semibold text-neutral-900 dark:text-white">Android (Chrome / Edge)</p>
                <p className="mt-1 text-xs leading-relaxed">
                  Abre el enlace publicado en Chrome, pulsa el menú <strong>⋮</strong> arriba a la derecha y selecciona <strong>Instalar aplicación</strong>.
                </p>
              </div>

              {!isPrivatePreviewUrl && (
                <button
                  type="button"
                  onClick={() => void handleCopyUrl()}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-neutral-300 bg-white px-4 text-xs font-medium text-neutral-900 transition hover:bg-neutral-100 dark:border-neutral-700 dark:bg-[#1C1C20] dark:text-white dark:hover:bg-neutral-800"
                >
                  {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  <span>{copied ? 'Enlace copiado al portapapeles' : 'Copiar enlace publicado'}</span>
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowMobileGuide(false)}
              className="mt-4 min-h-[44px] w-full rounded-xl bg-neutral-900 text-sm font-medium text-white transition hover:bg-neutral-800 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-200"
            >
              Cerrar
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 left-4 z-40 rounded-lg border border-neutral-300 bg-white/95 px-3.5 py-2 text-xs font-medium text-neutral-800 shadow-lg backdrop-blur-md dark:border-neutral-700 dark:bg-[#161618]/95 dark:text-neutral-200 md:bottom-5">
      Modo sin conexión — Alarmas y sonidos locales activos
    </div>
  );
};
