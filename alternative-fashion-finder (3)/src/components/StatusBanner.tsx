import { AlertCircle, AlertTriangle, CheckCircle2, X } from 'lucide-react';

export type BannerTone = 'error' | 'warning' | 'info' | 'success';

export interface BannerAction {
  label: string;
  onClick: () => void;
  variant?: 'primary' | 'secondary';
}

interface StatusBannerProps {
  tone: BannerTone;
  title: string;
  message: string;
  actions?: BannerAction[];
  onDismiss?: () => void;
}

const TONE_STYLES: Record<
  BannerTone,
  { container: string; title: string; text: string; icon: string }
> = {
  error: {
    container: 'border-red-800/80 bg-red-950/60',
    title: 'text-red-100',
    text: 'text-red-200',
    icon: 'text-red-400',
  },
  warning: {
    container: 'border-amber-700/80 bg-amber-950/50',
    title: 'text-[#F4F4F0]',
    text: 'text-amber-100/90',
    icon: 'text-[#FACC15]',
  },
  info: {
    container: 'border-zinc-700 bg-[#15171C]',
    title: 'text-[#F4F4F0]',
    text: 'text-zinc-300',
    icon: 'text-[#EAB308]',
  },
  success: {
    container: 'border-emerald-800/80 bg-emerald-950/50',
    title: 'text-emerald-100',
    text: 'text-emerald-200',
    icon: 'text-emerald-400',
  },
};

export function StatusBanner({
  tone,
  title,
  message,
  actions = [],
  onDismiss,
}: StatusBannerProps) {
  const styles = TONE_STYLES[tone];
  const Icon =
    tone === 'error'
      ? AlertCircle
      : tone === 'success'
        ? CheckCircle2
        : AlertTriangle;

  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`rounded-sm border p-4 sm:p-5 shadow-md ${styles.container}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${styles.icon}`} />
          <div className="min-w-0 flex-1">
            <h3 className={`text-sm font-semibold leading-snug ${styles.title}`}>{title}</h3>
            <p className={`mt-1 text-sm leading-relaxed break-words ${styles.text}`}>{message}</p>

            {actions.length > 0 && (
              <div className="mt-3.5 flex flex-wrap gap-2">
                {actions.map((action) => (
                  <button
                    key={action.label}
                    type="button"
                    onClick={action.onClick}
                    className={`min-h-[42px] cursor-pointer rounded-sm px-3.5 py-2 text-xs font-bold transition-colors whitespace-nowrap ${
                      action.variant === 'secondary'
                        ? 'border border-zinc-600 bg-[#0D0E11]/80 text-[#F4F4F0] hover:border-zinc-400 hover:bg-zinc-900'
                        : 'bg-[#EAB308] text-[#0D0E11] hover:bg-[#FACC15]'
                    }`}
                  >
                    {action.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss notification"
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-sm text-zinc-300 hover:bg-black/30 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}
