import React, { useState } from 'react';
import { Download, Share, X, WifiOff } from 'lucide-react';
import { usePWAInstall, useOnlineStatus } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ variant?: 'primary' | 'subtle' }> = ({ variant = 'primary' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return (
      <p className="text-sm font-semibold text-[#1E110E]">
        Installed as an app on this device.
      </p>
    );
  }

  const baseClass =
    variant === 'primary'
      ? 'lime-pill inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-extrabold uppercase tracking-wider whitespace-nowrap shrink-0 min-h-[44px]'
      : 'sticker-btn inline-flex items-center justify-center gap-2 rounded-full bg-[#FFF5F0] hover:bg-[#FFE0EF] px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-[#1E110E] whitespace-nowrap shrink-0 min-h-[44px]';

  if (isInstallable) {
    return (
      <button onClick={() => void install()} className={baseClass}>
        <Download className="w-4 h-4" />
        Install Bakbak
      </button>
    );
  }

  return (
    <>
      <button onClick={() => setShowIOSGuide(true)} className={baseClass}>
        <Share className="w-4 h-4" />
        {isIOS ? 'Install on iPhone' : 'Add to Home Screen'}
      </button>

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1E110E]/55 backdrop-blur-xs p-4"
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl sticker-card bg-[#FFF5F0] p-6 animate-fade-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 pb-4 border-b-2 border-[#1E110E]/15">
              <div>
                <h3 className="font-display text-lg font-black uppercase text-[#1E110E]">
                  Install Bakbak
                </h3>
                <p className="mt-1 text-xs text-[#5E4742]">
                  Launch full-screen straight from your home screen.
                </p>
              </div>
              <button
                onClick={() => setShowIOSGuide(false)}
                className="p-2 rounded-xl border-2 border-[#1E110E] bg-[#FFE0EF] text-[#1E110E] hover:bg-[#FFA4D3] min-w-[36px] min-h-[36px] flex items-center justify-center transition-colors"
                aria-label="Close guide"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ol className="mt-5 space-y-3 text-sm text-[#1E110E]">
              <li className="flex gap-3 items-start">
                <span className="font-mono text-xs font-bold rounded-full border border-[#1E110E] bg-[#9CFF57] text-[#1E110E] px-2 py-0.5 tabular-nums shrink-0">
                  01
                </span>
                <span>Tap the <strong>Share</strong> icon in Safari or your browser menu.</span>
              </li>
              <li className="flex gap-3 items-start">
                <span className="font-mono text-xs font-bold rounded-full border border-[#1E110E] bg-[#FFA4D3] text-[#1E110E] px-2 py-0.5 tabular-nums shrink-0">
                  02
                </span>
                <span>Scroll and select <strong>Add to Home Screen</strong>.</span>
              </li>
              <li className="flex gap-3 items-start">
                <span className="font-mono text-xs font-bold rounded-full border border-[#1E110E] bg-[#F15E48] text-[#FFF5F0] px-2 py-0.5 tabular-nums shrink-0">
                  03
                </span>
                <span>Tap <strong>Add</strong> to open in standalone voice mode.</span>
              </li>
            </ol>
            <button
              onClick={() => setShowIOSGuide(false)}
              className="mt-6 w-full lime-pill py-2.5 text-xs font-extrabold uppercase tracking-wider min-h-[44px]"
            >
              Done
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
    <div className="fixed bottom-20 md:bottom-5 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-full border-2 border-[#1E110E] bg-[#1E110E] px-4 py-2 text-xs font-bold text-[#FFF5F0] shadow-lg whitespace-nowrap">
      <WifiOff className="w-3.5 h-3.5 text-[#9CFF57]" />
      Offline — cached pages work; live voice needs internet.
    </div>
  );
};
