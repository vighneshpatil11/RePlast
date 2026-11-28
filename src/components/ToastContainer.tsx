import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import type { ToastMessage } from '../types/replast';

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-20 md:bottom-6 right-4 left-4 md:left-auto md:w-96 z-50 flex flex-col gap-2 pointer-events-none"
    >
      {toasts.map((toast) => {
        const isError = toast.tone === 'error';
        const isInfo = toast.tone === 'info';
        return (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto rounded-2xl px-4 py-3 shadow-lg border flex items-center justify-between gap-3 text-sm font-medium transition-all ${
              isError
                ? 'bg-red-50 border-red-200 text-red-900'
                : isInfo
                  ? 'bg-white border-[#DDE5DB] text-[#202923]'
                  : 'bg-[#174D38] border-[#113B2A] text-white'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {isError ? (
                <AlertCircle className="w-4 h-4 text-red-700 shrink-0" />
              ) : isInfo ? (
                <Info className="w-4 h-4 text-[#174D38] shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-[#A8C5A0] shrink-0" />
              )}
              <span className="truncate">{toast.text}</span>
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss notification"
              className={`p-1 rounded-lg shrink-0 cursor-pointer ${
                isError || isInfo
                  ? 'text-[#5A6B60] hover:bg-black/5'
                  : 'text-white/80 hover:text-white hover:bg-white/10'
              }`}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
