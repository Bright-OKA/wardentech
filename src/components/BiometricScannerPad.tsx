import React, { useState } from 'react';
import { FingerLabel } from '../data/wardenData';

export const FINGER_LABELS: FingerLabel[] = [
  'Right Thumb',
  'Left Thumb',
  'Right Index',
  'Left Index',
];

interface BiometricScannerPadProps {
  mode: 'enroll' | 'verify';
  selectedFinger?: FingerLabel;
  onSelectFinger?: (label: FingerLabel) => void;
  onComplete: (qualityPct: number) => void;
  disabled?: boolean;
  compact?: boolean;
  label?: string;
  helperText?: string;
}

export const BiometricScannerPad: React.FC<BiometricScannerPadProps> = ({
  mode,
  selectedFinger = 'Right Thumb',
  onSelectFinger,
  onComplete,
  disabled = false,
  compact = false,
  label,
  helperText,
}) => {
  const [samples, setSamples] = useState(0);
  const [scanning, setScanning] = useState(false);
  const [lastQuality, setLastQuality] = useState<number | null>(null);

  const requiredSamples = mode === 'enroll' ? 3 : 1;

  const handleScanTap = () => {
    if (disabled || scanning) return;
    setScanning(true);
    setTimeout(() => {
      setScanning(false);
      if (mode === 'verify') {
        const score = 95 + Math.floor(Math.random() * 5);
        setLastQuality(score);
        onComplete(score);
      } else {
        const next = samples + 1;
        setSamples(next);
        if (next >= requiredSamples) {
          const score = 93 + Math.floor(Math.random() * 6);
          setLastQuality(score);
          onComplete(score);
        }
      }
    }, 380);
  };

  const resetCapture = () => {
    setSamples(0);
    setLastQuality(null);
  };

  return (
    <div className="bg-surface-canvas rounded-md border border-outline-variant p-4 flex flex-col gap-3">
      {onSelectFinger && (
        <div className="flex flex-col gap-1.5">
          <span className="font-label text-[12px] font-semibold text-on-surface-variant">
            Select Finger to Capture
          </span>
          <div className="grid grid-cols-2 gap-2">
            {FINGER_LABELS.map((finger) => {
              const active = selectedFinger === finger;
              return (
                <button
                  key={finger}
                  type="button"
                  disabled={disabled || scanning}
                  onClick={() => {
                    onSelectFinger(finger);
                    resetCapture();
                  }}
                  className={`min-h-[38px] px-2.5 py-1.5 rounded border font-label text-[12px] font-semibold transition-colors ${
                    active
                      ? 'bg-primary text-on-primary border-primary'
                      : 'bg-surface text-on-surface border-outline-variant hover:bg-surface-subtle'
                  }`}
                >
                  {finger}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex flex-col items-center text-center gap-2.5 py-1">
        <button
          type="button"
          disabled={disabled || scanning}
          onClick={handleScanTap}
          className={`relative rounded-full flex items-center justify-center border-2 transition-all ${
            compact ? 'w-20 h-20' : 'w-24 h-24'
          } ${
            disabled
              ? 'bg-surface border-outline-variant text-outline cursor-not-allowed'
              : scanning
              ? 'bg-primary-container border-primary text-primary scale-95'
              : lastQuality !== null
              ? 'bg-success-container border-secondary text-secondary-accessible'
              : 'bg-surface border-primary/40 text-primary hover:bg-surface-subtle active:scale-95'
          }`}
          aria-label={label ?? (mode === 'enroll' ? 'Tap to capture fingerprint' : 'Tap fingerprint sensor to sign in')}
        >
          <span
            className={`material-symbols-outlined ${compact ? 'text-[42px]' : 'text-[50px]'} ${
              scanning ? 'animate-pulse' : ''
            }`}
            aria-hidden="true"
          >
            fingerprint
          </span>
        </button>

        {mode === 'enroll' && (
          <div className="flex items-center gap-1.5" aria-label="Capture progress">
            {[1, 2, 3].map((step) => (
              <span
                key={step}
                className={`h-1.5 w-7 rounded-full transition-colors ${
                  samples >= step ? 'bg-secondary' : 'bg-outline-variant'
                }`}
              />
            ))}
          </div>
        )}

        <div>
          <p className="font-title text-[14px] font-semibold text-on-surface">
            {scanning
              ? 'Reading ridge template...'
              : lastQuality !== null
              ? mode === 'enroll'
                ? `${selectedFinger} Captured (${lastQuality}% Quality)`
                : `Sensor Match Verified (${lastQuality}%)`
              : label ??
                (mode === 'enroll'
                  ? `Tap sensor to capture (${samples}/${requiredSamples})`
                  : 'Tap Fingerprint Sensor to Verify')}
          </p>
          <p className="font-body text-[12px] text-on-surface-variant mt-0.5">
            {helperText ??
              (mode === 'enroll'
                ? 'Press sensor 3 times to build encrypted ISO-19794 template'
                : 'Uses hardware optical sensor on Sunmi V2s Plus terminal')}
          </p>
        </div>

        {mode === 'enroll' && samples > 0 && lastQuality !== null && (
          <button
            type="button"
            onClick={resetCapture}
            className="font-label text-[12px] font-semibold text-primary hover:underline"
          >
            Recapture {selectedFinger}
          </button>
        )}
      </div>
    </div>
  );
};
