import { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-sm border border-[#EAB308]/60 bg-[#15171C] px-2.5 sm:px-3.5 py-2 text-xs font-semibold text-[#FACC15] transition-colors hover:border-[#EAB308] hover:bg-[#1B1E25] whitespace-nowrap shrink-0"
      >
        <Download className="h-3.5 w-3.5 shrink-0" />
        <span className="hidden xs:inline sm:inline">Install</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-sm border border-zinc-700 bg-[#15171C] px-2.5 sm:px-3.5 py-2 text-xs font-semibold text-[#F4F4F0] transition-colors hover:border-[#EAB308] hover:text-[#FACC15] whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5 shrink-0" />
          <span>Install</span>
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 sm:items-center"
          >
            <div className="w-full max-w-sm rounded-sm border border-zinc-700 bg-[#15171C] p-5 text-[#F4F4F0] shadow-2xl">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-[#EAB308]">Add to Home Screen</p>
                  <h3 id="ios-install-title" className="font-display mt-0.5 text-2xl font-bold">
                    Install AltFashion on iOS
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close installation guide"
                  className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-sm text-zinc-400 hover:bg-zinc-800 hover:text-[#F4F4F0]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ol className="mt-4 space-y-2.5 text-sm text-zinc-300">
                <li className="flex items-start gap-2.5">
                  <span className="font-mono-tabular font-bold text-[#FACC15]">1.</span>
                  <span>
                    Tap the <strong className="text-[#F4F4F0]">Share</strong>{' '}
                    <Share className="inline h-3.5 w-3.5 text-[#EAB308]" /> button in Safari&apos;s
                    toolbar.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono-tabular font-bold text-[#FACC15]">2.</span>
                  <span>
                    Scroll down and tap{' '}
                    <strong className="text-[#F4F4F0]">Add to Home Screen</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono-tabular font-bold text-[#FACC15]">3.</span>
                  <span>
                    Tap <strong className="text-[#F4F4F0]">Add</strong> to launch AltFashion as a
                    standalone app.
                  </span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 min-h-[44px] w-full cursor-pointer rounded-sm bg-[#EAB308] px-4 py-2.5 text-xs font-bold text-[#0D0E11] hover:bg-[#FACC15]"
              >
                Got It
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
