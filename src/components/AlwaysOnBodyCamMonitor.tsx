import React, { useState, useEffect, useRef } from 'react';
import { useWarden } from '../context/WardenContext';
import { STITCH_IMAGES } from '../data/wardenData';
import { SafeImage } from './SafeImage';

interface AlwaysOnBodyCamMonitorProps {
  variant: 'dock' | 'strip';
  onOpenFull?: () => void;
}

function formatDuration(sec: number) {
  const h = Math.floor(sec / 3600);
  const m = String(Math.floor((sec % 3600) / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return h > 0 ? `${String(h).padStart(2, '0')}:${m}:${s}` : `${m}:${s}`;
}

export const AlwaysOnBodyCamMonitor: React.FC<AlwaysOnBodyCamMonitorProps> = ({
  variant,
  onOpenFull,
}) => {
  const {
    wardens,
    signedInOfficerId,
    scannedPlate,
    setScannedPlate,
    currentZone,
    bodyCamActive,
    liveRecordingActive,
    setLiveRecordingActive,
    liveRecordSeconds,
    resetLiveRecordSeconds,
    hdrSharpnessLock,
    setHdrSharpnessLock,
    lowLightBoost,
    setLowLightBoost,
    saveBodyCamRecording,
    lookupVehicle,
    showToast,
  } = useWarden();

  const [expanded, setExpanded] = useState(false);
  const [zoom2x, setZoom2x] = useState(false);
  const [webcamActive, setWebcamActive] = useState(false);

  const webcamVideoRef = useRef<HTMLVideoElement | null>(null);
  const webcamStreamRef = useRef<MediaStream | null>(null);

  const officer = wardens.find((w) => w.id === signedInOfficerId) ?? wardens[0];
  const vehicle = lookupVehicle(scannedPlate);

  useEffect(() => {
    return () => {
      if (webcamStreamRef.current) {
        webcamStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const handleToggleWebcam = async () => {
    if (webcamActive) {
      webcamStreamRef.current?.getTracks().forEach((t) => t.stop());
      webcamStreamRef.current = null;
      setWebcamActive(false);
      showToast('Switched live Incident Lens back to crisp 1080p60 HDR feed', 'info');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'environment' },
        audio: false,
      });
      webcamStreamRef.current = stream;
      if (webcamVideoRef.current) {
        webcamVideoRef.current.srcObject = stream;
      }
      setWebcamActive(true);
      showToast('Live device camera streaming on Incident Lens', 'success');
    } catch {
      showToast('Device camera unavailable · Using crisp 1080p60 HDR optical feed', 'info');
    }
  };

  const handleSaveAndSend = () => {
    saveBodyCamRecording({
      plateNo: scannedPlate || 'GR-4821-24',
      offenceTitle: 'Active Patrol Incident Recording',
      zone: currentZone,
      durationSec: Math.max(8, liveRecordSeconds),
      autoSendToOwner: true,
    });
    resetLiveRecordSeconds();
    setLiveRecordingActive(true);
  };

  const incidentOpticalStyle: React.CSSProperties = {
    filter: lowLightBoost
      ? 'brightness(1.16) contrast(1.12) saturate(1.06)'
      : hdrSharpnessLock
      ? 'brightness(1.03) contrast(1.06) saturate(1.04)'
      : 'none',
    transform: zoom2x ? 'scale(1.36)' : 'scale(1)',
    transition: 'transform 200ms cubic-bezier(0.16, 1, 0.3, 1), filter 200ms ease',
  };

  const wardenOpticalStyle: React.CSSProperties = {
    filter: lowLightBoost
      ? 'brightness(1.16) contrast(1.1)'
      : hdrSharpnessLock
      ? 'brightness(1.03) contrast(1.05)'
      : 'none',
    transition: 'filter 200ms ease',
  };

  const isRec = bodyCamActive && liveRecordingActive;

  if (variant === 'strip') {
    return (
      <section
        aria-label="Always-On Dual Body Camera Recording"
        className="shrink-0 bg-on-surface text-surface border-b border-outline-variant/40 select-none"
      >
        {/* Top live telemetry & quick controls */}
        <div className="px-3 py-1.5 flex items-center justify-between gap-2 bg-on-surface border-b border-white/10">
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                isRec ? 'bg-error animate-pulse' : 'bg-warning'
              }`}
              aria-hidden="true"
            />
            <span className="font-mono text-[11px] font-semibold tabular-nums whitespace-nowrap">
              {isRec ? `REC ${formatDuration(liveRecordSeconds)}` : 'STANDBY'}
            </span>
            <span className="text-[11px] text-surface/70 truncate">
              · {scannedPlate}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setZoom2x((z) => !z)}
              className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-semibold whitespace-nowrap shrink-0 ${
                zoom2x ? 'bg-primary text-on-primary' : 'bg-white/10 text-surface/90 hover:bg-white/20'
              }`}
              title="Toggle 2x sharp optical zoom"
            >
              {zoom2x ? '2x' : '1x'}
            </button>
            <button
              type="button"
              onClick={() => setLowLightBoost(!lowLightBoost)}
              className={`px-1.5 py-0.5 rounded font-label text-[10px] font-semibold whitespace-nowrap shrink-0 ${
                lowLightBoost
                  ? 'bg-warning text-on-warning'
                  : 'bg-white/10 text-surface/90 hover:bg-white/20'
              }`}
              title="Boost low-light sharpness"
            >
              Night+
            </button>
            <button
              type="button"
              onClick={handleSaveAndSend}
              className="px-2 py-0.5 rounded bg-secondary-accessible text-on-secondary-accessible font-label text-[10px] font-semibold whitespace-nowrap shrink-0 hover:opacity-95"
              title="Save recorded incident and send to registered car owner"
            >
              Send Clip
            </button>
            <button
              type="button"
              onClick={() => setExpanded((e) => !e)}
              aria-label={expanded ? 'Compact bodycam monitor' : 'Expand bodycam monitor'}
              className="w-6 h-5 rounded bg-white/10 text-surface inline-flex items-center justify-center hover:bg-white/20 shrink-0"
            >
              <span className="material-symbols-outlined text-[15px]">
                {expanded ? 'keyboard_arrow_up' : 'keyboard_arrow_down'}
              </span>
            </button>
          </div>
        </div>

        {/* Always-Visible Sharp Dual-Lens Feed (Incident + Warden) */}
        <div
          className={`grid grid-cols-2 gap-[2px] bg-black transition-all duration-200 ${
            expanded ? 'h-[138px]' : 'h-[80px]'
          }`}
        >
          {/* Lens A: Incident */}
          <div className="relative overflow-hidden bg-on-surface h-full">
            {webcamActive ? (
              <video
                ref={webcamVideoRef}
                autoPlay
                muted
                playsInline
                style={incidentOpticalStyle}
                className="w-full h-full object-cover"
              />
            ) : (
              <SafeImage
                src={STITCH_IMAGES.bodyCamIncident}
                alt={`Live incident lens for ${scannedPlate}`}
                fallbackText="INCIDENT"
                style={incidentOpticalStyle}
                className="w-full h-full object-cover"
              />
            )}
            <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-on-surface/85 text-surface font-mono text-[9px] font-semibold pointer-events-none">
              INCIDENT · {scannedPlate}
            </span>
          </div>

          {/* Lens B: Warden */}
          <div className="relative overflow-hidden bg-on-surface h-full">
            <SafeImage
              src={STITCH_IMAGES.bodyCamWarden}
              alt={`Live warden lens for ${officer.name}`}
              fallbackText="WARDEN"
              style={wardenOpticalStyle}
              className="w-full h-full object-cover object-top"
            />
            <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-on-surface/85 text-surface font-mono text-[9px] font-semibold truncate max-w-[92%] pointer-events-none">
              WARDEN · {officer.shortName}
            </span>
          </div>
        </div>

        {expanded && onOpenFull && (
          <div className="px-3 py-1.5 bg-on-surface flex items-center justify-between gap-2 text-[11px] border-t border-white/10">
            <span className="text-surface/80 truncate">
              Owner: {vehicle.ownerName} ({vehicle.ownerPhone})
            </span>
            <button
              type="button"
              onClick={onOpenFull}
              className="font-label font-semibold text-secondary whitespace-nowrap shrink-0 hover:underline"
            >
              Open BodyCam Studio
            </button>
          </div>
        )}
      </section>
    );
  }

  // Desktop / Admin Docked Persistent Monitor (Always Visible in Bottom-Right Corner)
  return (
    <aside
      aria-label="Always-On Dual Body Camera Monitor"
      className={`fixed bottom-4 right-4 z-40 bg-surface rounded-md border border-outline-variant shadow-[0_12px_32px_rgba(11,28,48,0.22)] overflow-hidden flex flex-col transition-all duration-200 ${
        expanded ? 'w-[468px] max-w-[calc(100vw-2rem)]' : 'w-[318px] max-w-[calc(100vw-2rem)]'
      }`}
    >
      {/* Crisp Header Bar */}
      <div className="px-3 py-2 bg-on-surface text-surface flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              isRec ? 'bg-error animate-pulse' : 'bg-warning'
            }`}
            aria-hidden="true"
          />
          <span className="font-mono text-[11px] font-semibold tabular-nums whitespace-nowrap">
            {isRec ? `REC ${formatDuration(liveRecordSeconds)} · 1080p60` : 'STANDBY'}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setLiveRecordingActive(!liveRecordingActive)}
            className="px-2 py-0.5 rounded bg-white/15 text-surface font-label text-[10px] font-semibold whitespace-nowrap shrink-0 hover:bg-white/25"
            title={liveRecordingActive ? 'Pause active recording' : 'Resume active recording'}
          >
            {liveRecordingActive ? 'Pause' : 'Record'}
          </button>
          {onOpenFull && (
            <button
              type="button"
              onClick={onOpenFull}
              className="px-2 py-0.5 rounded bg-primary text-on-primary font-label text-[10px] font-semibold whitespace-nowrap shrink-0 hover:opacity-95"
            >
              Studio
            </button>
          )}
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            aria-label={expanded ? 'Compact monitor size' : 'Expand monitor size'}
            title={expanded ? 'Compact view' : 'Expand view'}
            className="w-6 h-6 rounded bg-white/10 text-surface inline-flex items-center justify-center hover:bg-white/20 shrink-0"
          >
            <span className="material-symbols-outlined text-[15px]">
              {expanded ? 'close_fullscreen' : 'open_in_full'}
            </span>
          </button>
        </div>
      </div>

      {/* Sharp Dual-Lens Viewport (Incident + Warden Side by Side) */}
      <div
        className={`grid grid-cols-2 gap-[2px] bg-on-surface ${
          expanded ? 'h-[176px]' : 'h-[108px]'
        }`}
      >
        {/* Lens A: Incident */}
        <div className="relative overflow-hidden bg-on-surface h-full">
          {webcamActive ? (
            <video
              ref={webcamVideoRef}
              autoPlay
              muted
              playsInline
              style={incidentOpticalStyle}
              className="w-full h-full object-cover"
            />
          ) : (
            <SafeImage
              src={STITCH_IMAGES.bodyCamIncident}
              alt={`Live Incident camera feed for ${scannedPlate}`}
              fallbackText="INCIDENT"
              style={incidentOpticalStyle}
              className="w-full h-full object-cover"
            />
          )}
          <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-on-surface/85 text-surface font-mono text-[9px] font-semibold pointer-events-none">
            INCIDENT
          </span>
          <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded bg-on-surface/85 text-surface font-mono text-[9px] font-semibold pointer-events-none">
            {scannedPlate} · HDR
          </span>
        </div>

        {/* Lens B: Warden */}
        <div className="relative overflow-hidden bg-on-surface h-full">
          <SafeImage
            src={STITCH_IMAGES.bodyCamWarden}
            alt={`Live Warden camera feed for ${officer.name}`}
            fallbackText="WARDEN"
            style={wardenOpticalStyle}
            className="w-full h-full object-cover object-top"
          />
          <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-on-surface/85 text-surface font-mono text-[9px] font-semibold pointer-events-none">
            WARDEN
          </span>
          <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded bg-on-surface/85 text-surface font-mono text-[9px] font-semibold truncate max-w-[90%] pointer-events-none">
            {officer.shortName}
          </span>
        </div>
      </div>

      {/* Expanded Plate & Device Cam Bar */}
      {expanded && (
        <div className="px-3 py-2 bg-surface-canvas border-t border-outline-variant flex items-center justify-between gap-2">
          <input
            type="text"
            value={scannedPlate}
            onChange={(e) => setScannedPlate(e.target.value.toUpperCase())}
            aria-label="Vehicle plate in active recording"
            className="w-[116px] min-h-[30px] px-2 rounded bg-surface border border-outline-variant font-mono text-[11px] font-semibold uppercase"
          />
          <span className="font-body text-[11px] text-on-surface-variant truncate flex-1">
            {vehicle.ownerName} · {vehicle.ownerPhone}
          </span>
          <button
            type="button"
            onClick={handleToggleWebcam}
            className={`px-2 py-1 rounded border font-label text-[11px] font-semibold whitespace-nowrap shrink-0 ${
              webcamActive
                ? 'bg-primary-container text-on-primary-container border-primary'
                : 'bg-surface text-on-surface border-outline-variant'
            }`}
          >
            {webcamActive ? 'Cam On' : 'Live Cam'}
          </button>
        </div>
      )}

      {/* Action & Sharpness Bar */}
      <div className="px-2.5 py-2 bg-surface border-t border-outline-variant flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setZoom2x((z) => !z)}
            className={`px-2 py-1 rounded border font-mono text-[10px] font-semibold whitespace-nowrap shrink-0 ${
              zoom2x
                ? 'bg-primary text-on-primary border-primary'
                : 'bg-surface text-on-surface border-outline-variant hover:bg-surface-canvas'
            }`}
          >
            {zoom2x ? '2x' : '1x'}
          </button>
          <button
            type="button"
            onClick={() => setHdrSharpnessLock(!hdrSharpnessLock)}
            className={`px-2 py-1 rounded border font-label text-[10px] font-semibold whitespace-nowrap shrink-0 ${
              hdrSharpnessLock
                ? 'bg-secondary-container text-on-secondary-container border-secondary/30'
                : 'bg-surface text-on-surface-variant border-outline-variant'
            }`}
          >
            HDR
          </button>
          <button
            type="button"
            onClick={() => setLowLightBoost(!lowLightBoost)}
            className={`px-2 py-1 rounded border font-label text-[10px] font-semibold whitespace-nowrap shrink-0 ${
              lowLightBoost
                ? 'bg-warning-container text-on-warning-container border-warning/40'
                : 'bg-surface text-on-surface-variant border-outline-variant'
            }`}
          >
            Night+
          </button>
        </div>

        <button
          type="button"
          onClick={handleSaveAndSend}
          className="px-2.5 py-1 rounded bg-secondary-accessible text-on-secondary-accessible font-label text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 hover:opacity-95"
        >
          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
            send
          </span>
          <span>Send to Owner</span>
        </button>
      </div>
    </aside>
  );
};
