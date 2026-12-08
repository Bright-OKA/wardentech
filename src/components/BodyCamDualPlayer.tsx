import React, { useState, useEffect, useRef } from 'react';
import { BodyCamRecording, STITCH_IMAGES } from '../data/wardenData';
import { useWarden } from '../context/WardenContext';
import { SafeImage } from './SafeImage';

type LensLayout = 'side-by-side' | 'pip-incident' | 'pip-warden';

interface BodyCamDualPlayerProps {
  mode: 'live' | 'playback';
  recording?: BodyCamRecording | null;
  compact?: boolean;
  defaultPlate?: string;
  defaultOffenceTitle?: string;
  onClipSaved?: (rec: BodyCamRecording) => void;
}

function formatDuration(sec: number) {
  const m = String(Math.floor(sec / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

export const BodyCamDualPlayer: React.FC<BodyCamDualPlayerProps> = ({
  mode,
  recording,
  compact = false,
  defaultPlate = 'GR-4821-24',
  defaultOffenceTitle = 'Unauthorized Curb Parking',
  onClipSaved,
}) => {
  const {
    wardens,
    signedInOfficerId,
    currentZone,
    liveRecordingActive,
    setLiveRecordingActive,
    liveRecordSeconds,
    resetLiveRecordSeconds,
    hdrSharpnessLock,
    setHdrSharpnessLock,
    lowLightBoost,
    setLowLightBoost,
    saveBodyCamRecording,
    sendBodyCamToOwner,
    lookupVehicle,
    showToast,
  } = useWarden();

  const officer = wardens.find((w) => w.id === signedInOfficerId) ?? wardens[0];

  const [layout, setLayout] = useState<LensLayout>('side-by-side');
  const [zoom2x, setZoom2x] = useState(false);

  // Playback state
  const [isPlaying, setIsPlaying] = useState(false);
  const [playSecond, setPlaySecond] = useState(0);

  // Live capture state synchronized with global active recording
  const isRecording = mode === 'live' && liveRecordingActive;
  const recordSeconds = liveRecordSeconds;
  const [capturePlate, setCapturePlate] = useState(defaultPlate);
  const [autoSendOnStop, setAutoSendOnStop] = useState(true);
  const [webcamActive, setWebcamActive] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const webcamVideoRef = useRef<HTMLVideoElement | null>(null);
  const webcamStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const incidentImgRef = useRef<HTMLImageElement | null>(null);
  const wardenImgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    setCapturePlate(defaultPlate);
  }, [defaultPlate]);

  useEffect(() => {
    setPlaySecond(0);
    setIsPlaying(false);
  }, [recording?.id]);

  // Playback timer
  useEffect(() => {
    if (mode !== 'playback' || !isPlaying || !recording) return;
    const id = setInterval(() => {
      setPlaySecond((prev) => {
        if (prev + 1 >= recording.durationSec) {
          setIsPlaying(false);
          return 0;
        }
        return prev + 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [isPlaying, mode, recording]);

  // Live recording timer ticks globally in WardenContext

  useEffect(() => {
    const inc = new Image();
    inc.src = STITCH_IMAGES.bodyCamIncident;
    incidentImgRef.current = inc;

    const wrd = new Image();
    wrd.src = STITCH_IMAGES.bodyCamWarden;
    wardenImgRef.current = wrd;

    return () => {
      if (webcamStreamRef.current) {
        webcamStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  // Draw sharp dual-lens composite frame into hidden canvas whenever recording
  useEffect(() => {
    if (!isRecording) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const renderFrame = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.fillStyle = '#0B1C30';
      ctx.fillRect(0, 0, w, h);

      // Left half: Incident Lens (or live webcam if enabled)
      if (webcamActive && webcamVideoRef.current && webcamVideoRef.current.readyState >= 2) {
        ctx.drawImage(webcamVideoRef.current, 0, 0, w / 2, h);
      } else if (incidentImgRef.current && incidentImgRef.current.complete) {
        ctx.drawImage(incidentImgRef.current, 0, 0, w / 2, h);
      }

      // Right half: Warden Lens
      if (wardenImgRef.current && wardenImgRef.current.complete) {
        ctx.drawImage(wardenImgRef.current, w / 2, 0, w / 2, h);
      }

      // Clean optical divider & crisp corner tags
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(w / 2 - 1, 0, 2, h);

      ctx.fillStyle = 'rgba(11, 28, 48, 0.85)';
      ctx.fillRect(12, 12, 210, 28);
      ctx.fillRect(w / 2 + 12, 12, 210, 28);
      ctx.fillRect(12, h - 38, w - 24, 26);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 13px monospace';
      ctx.fillText('LENS A · INCIDENT 1080p60 HDR', 20, 30);
      ctx.fillText('LENS B · WARDEN 1080p60 HDR', w / 2 + 20, 30);
      ctx.fillText(
        `REC · ${officer.id} (${officer.name}) · PLATE ${capturePlate || 'GR-4821-24'} · ${new Date()
          .toTimeString()
          .slice(0, 8)} · HDR SHARP`,
        20,
        h - 20
      );

      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, [isRecording, webcamActive, officer.id, officer.name, capturePlate]);

  const handleToggleWebcam = async () => {
    if (webcamActive) {
      webcamStreamRef.current?.getTracks().forEach((t) => t.stop());
      webcamStreamRef.current = null;
      setWebcamActive(false);
      showToast('Switched Incident Lens back to high-definition optical feed', 'info');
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
      showToast('Live device camera connected to Incident Lens (HDR Sharpness active)', 'success');
    } catch {
      showToast('Device camera unavailable · Using crisp 1080p60 HDR optical feed', 'info');
    }
  };

  const startLiveRecording = () => {
    resetLiveRecordSeconds();
    setLiveRecordingActive(true);
    chunksRef.current = [];

    try {
      const canvas = canvasRef.current;
      if (canvas && typeof MediaRecorder !== 'undefined' && 'captureStream' in canvas) {
        const stream = canvas.captureStream(24);
        const recorder = new MediaRecorder(stream, {
          mimeType: MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
            ? 'video/webm;codecs=vp9'
            : 'video/webm',
        });
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunksRef.current.push(ev.data);
        };
        recorder.start(250);
        mediaRecorderRef.current = recorder;
      }
    } catch {
      mediaRecorderRef.current = null;
    }

    showToast('Dual-Lens Body Camera recording Incident & Warden in 1080p60 HDR', 'success');
  };

  const stopAndSaveRecording = () => {
    const finalSec = Math.max(5, recordSeconds);
    setLiveRecordingActive(false);

    const finalize = (videoUrl?: string) => {
      const saved = saveBodyCamRecording({
        plateNo: capturePlate,
        offenceTitle: defaultOffenceTitle,
        zone: currentZone,
        durationSec: finalSec,
        videoUrl,
        autoSendToOwner: autoSendOnStop,
      });
      resetLiveRecordSeconds();
      onClipSaved?.(saved);
    };

    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.onstop = () => {
        if (chunksRef.current.length > 0) {
          const blob = new Blob(chunksRef.current, { type: 'video/webm' });
          const url = URL.createObjectURL(blob);
          finalize(url);
        } else {
          finalize();
        }
      };
      recorder.stop();
      mediaRecorderRef.current = null;
    } else {
      finalize();
    }
  };

  const incidentSrc = recording?.incidentImage ?? STITCH_IMAGES.bodyCamIncident;
  const wardenSrc = recording?.wardenImage ?? STITCH_IMAGES.bodyCamWarden;
  const activePlate = mode === 'playback' && recording ? recording.plateNo : capturePlate;
  const ownerPreview = lookupVehicle(activePlate);

  // Sharp, always-visible optical clarity filter (never dimmed or blurred)
  const opticalStyle: React.CSSProperties = {
    filter: lowLightBoost
      ? 'brightness(1.16) contrast(1.12) saturate(1.06)'
      : hdrSharpnessLock
      ? 'brightness(1.03) contrast(1.06) saturate(1.04)'
      : 'none',
    transform: zoom2x ? 'scale(1.38)' : 'scale(1)',
    transition: 'transform 200ms cubic-bezier(0.16, 1, 0.3, 1), filter 200ms ease',
  };

  const incidentLabel = mode === 'playback' && recording ? recording.plateNo : activePlate;
  const wardenLabel = mode === 'playback' && recording ? recording.wardenName : officer.name;

  return (
    <div className="bg-surface rounded-md border border-outline-variant overflow-hidden flex flex-col">
      {/* Optical Control Header Bar */}
      <div className="px-3.5 py-2.5 bg-surface-canvas border-b border-outline-variant flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 font-label text-[12px] font-semibold ${
              isRecording
                ? 'text-error'
                : mode === 'playback' && isPlaying
                ? 'text-secondary-accessible'
                : 'text-primary'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                isRecording
                  ? 'bg-error animate-pulse'
                  : mode === 'playback' && isPlaying
                  ? 'bg-secondary'
                  : 'bg-primary'
              }`}
            />
            <span>
              {mode === 'live'
                ? isRecording
                  ? `REC ${formatDuration(recordSeconds)} · 1080p60 HDR`
                  : 'Dual-Lens Live Feed · 1080p60 HDR'
                : `${recording?.id ?? 'Clip'} · ${recording?.resolution ?? '1080p60 HDR'}`}
            </span>
          </span>
        </div>

        {/* View Mode & Sharpness Controls */}
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex rounded bg-surface border border-outline-variant p-0.5">
            {(
              [
                { id: 'side-by-side', label: 'Dual' },
                { id: 'pip-incident', label: 'Incident+' },
                { id: 'pip-warden', label: 'Warden+' },
              ] as const
            ).map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setLayout(v.id)}
                className={`px-2 py-0.5 rounded font-label text-[11px] font-semibold whitespace-nowrap ${
                  layout === v.id
                    ? 'bg-primary text-on-primary'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setZoom2x((z) => !z)}
            className={`px-2 py-1 rounded border font-mono text-[11px] font-semibold ${
              zoom2x
                ? 'bg-primary text-on-primary border-primary'
                : 'bg-surface text-on-surface border-outline-variant hover:bg-surface-subtle'
            }`}
            title="Toggle sharp optical zoom on Incident plate"
          >
            {zoom2x ? '2x Zoom' : '1x'}
          </button>

          <button
            type="button"
            onClick={() => setHdrSharpnessLock(!hdrSharpnessLock)}
            className={`px-2 py-1 rounded border font-label text-[11px] font-semibold ${
              hdrSharpnessLock
                ? 'bg-secondary-container text-on-secondary-container border-secondary/30'
                : 'bg-surface text-on-surface-variant border-outline-variant'
            }`}
            title="Keep optical sharpness and exposure crisp at all times"
          >
            HDR Sharp
          </button>

          <button
            type="button"
            onClick={() => setLowLightBoost(!lowLightBoost)}
            className={`px-2 py-1 rounded border font-label text-[11px] font-semibold ${
              lowLightBoost
                ? 'bg-warning-container text-on-warning-container border-warning/40'
                : 'bg-surface text-on-surface-variant border-outline-variant'
            }`}
            title="Enhance shadow & low-light clarity"
          >
            Night+
          </button>
        </div>
      </div>

      {/* Dual-Lens Optical Viewport */}
      {mode === 'playback' && recording?.videoUrl ? (
        <div className="bg-on-surface relative">
          <video
            src={recording.videoUrl}
            controls
            playsInline
            style={opticalStyle}
            className="w-full max-h-[340px] object-contain bg-on-surface"
          />
        </div>
      ) : layout === 'side-by-side' ? (
        <div
          className={`grid ${
            compact ? 'grid-cols-2' : 'grid-cols-1 md:grid-cols-2'
          } gap-[2px] bg-on-surface`}
        >
          {/* Lens A: Incident Camera */}
          <div className={`relative overflow-hidden bg-on-surface ${compact ? 'h-[170px]' : 'h-[240px]'}`}>
            {mode === 'live' && webcamActive ? (
              <video
                ref={webcamVideoRef}
                autoPlay
                muted
                playsInline
                style={opticalStyle}
                className="w-full h-full object-cover"
              />
            ) : (
              <SafeImage
                src={incidentSrc}
                alt={`Incident bodycam view of vehicle ${incidentLabel}`}
                fallbackText="INCIDENT LENS"
                style={opticalStyle}
                className="w-full h-full object-cover"
              />
            )}
            <div className="absolute top-2 left-2 px-2 py-0.5 rounded bg-on-surface/85 text-surface font-mono text-[10px] font-semibold tracking-wide pointer-events-none">
              LENS A · INCIDENT ({incidentLabel})
            </div>
            <div className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-on-surface/80 text-surface font-mono text-[10px] pointer-events-none">
              99% Sharp · Plate Clear
            </div>
          </div>

          {/* Lens B: Warden-Facing Camera */}
          <div className={`relative overflow-hidden bg-on-surface ${compact ? 'h-[170px]' : 'h-[240px]'}`}>
            <SafeImage
              src={wardenSrc}
              alt={`Warden camera view of ${wardenLabel}`}
              fallbackText="WARDEN LENS"
              style={
                lowLightBoost
                  ? { filter: 'brightness(1.16) contrast(1.1)' }
                  : hdrSharpnessLock
                  ? { filter: 'brightness(1.03) contrast(1.05)' }
                  : undefined
              }
              className="w-full h-full object-cover object-top"
            />
            <div className="absolute top-2 left-2 px-2 py-0.5 rounded bg-on-surface/85 text-surface font-mono text-[10px] font-semibold tracking-wide pointer-events-none">
              LENS B · WARDEN
            </div>
            <div className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-on-surface/80 text-surface font-mono text-[10px] truncate max-w-[90%] pointer-events-none">
              {wardenLabel}
            </div>
          </div>
        </div>
      ) : (
        /* Picture-in-Picture Dual Mode */
        <div className={`relative overflow-hidden bg-on-surface ${compact ? 'h-[220px]' : 'h-[310px]'}`}>
          {layout === 'pip-incident' && mode === 'live' && webcamActive ? (
            <video
              ref={webcamVideoRef}
              autoPlay
              muted
              playsInline
              style={opticalStyle}
              className="w-full h-full object-cover"
            />
          ) : (
            <SafeImage
              src={layout === 'pip-incident' ? incidentSrc : wardenSrc}
              alt={layout === 'pip-incident' ? 'Incident primary lens' : 'Warden primary lens'}
              fallbackText="PRIMARY LENS"
              style={opticalStyle}
              className={`w-full h-full object-cover ${layout === 'pip-warden' ? 'object-top' : ''}`}
            />
          )}

          <div className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded bg-on-surface/85 text-surface font-mono text-[11px] font-semibold pointer-events-none">
            {layout === 'pip-incident'
              ? `PRIMARY: INCIDENT (${incidentLabel})`
              : `PRIMARY: WARDEN (${wardenLabel})`}
          </div>

          {/* Sharp PiP Inset showing the second feed simultaneously */}
          <button
            type="button"
            onClick={() =>
              setLayout(layout === 'pip-incident' ? 'pip-warden' : 'pip-incident')
            }
            title="Tap inset to swap Incident and Warden primary view"
            className={`absolute bottom-2.5 right-2.5 ${
              compact ? 'w-[104px] h-[72px]' : 'w-[148px] h-[100px]'
            } rounded overflow-hidden border-2 border-surface shadow-lg bg-on-surface group`}
          >
            <SafeImage
              src={layout === 'pip-incident' ? wardenSrc : incidentSrc}
              alt="Secondary bodycam lens"
              fallbackText="DUAL LENS"
              className={`w-full h-full object-cover ${
                layout === 'pip-incident' ? 'object-top' : ''
              }`}
            />
            <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-on-surface/85 text-surface font-mono text-[9px] font-semibold">
              {layout === 'pip-incident' ? 'WARDEN' : 'INCIDENT'}
            </span>
          </button>
        </div>
      )}

      {/* Hidden offscreen canvas used to encode crisp dual-lens WebM recordings */}
      <canvas ref={canvasRef} width={1280} height={480} className="hidden" />

      {/* Bottom Interactive Controls (Live Recording vs Playback + Send to Owner) */}
      {mode === 'live' ? (
        <div className="p-3.5 bg-surface flex flex-col gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
            <label className="flex flex-col gap-1">
              <span className="font-label text-[12px] font-semibold text-on-surface-variant">
                Vehicle Plate in Incident
              </span>
              <input
                type="text"
                value={capturePlate}
                onChange={(e) => setCapturePlate(e.target.value.toUpperCase())}
                placeholder="GR-4821-24"
                className="min-h-[40px] px-3 rounded bg-surface-canvas border border-outline-variant font-mono text-[13px] font-semibold uppercase focus:border-primary focus:outline-none"
              />
            </label>

            <div className="bg-surface-canvas rounded border border-outline-variant px-3 py-2 flex flex-col">
              <span className="font-label text-[11px] font-semibold text-on-surface-variant">
                Registered Owner Recipient
              </span>
              <span className="font-title text-[12px] font-semibold text-on-surface truncate">
                {ownerPreview.ownerName} · <span className="font-mono">{ownerPreview.ownerPhone}</span>
              </span>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 font-label text-[12px] font-semibold text-on-surface cursor-pointer">
            <input
              type="checkbox"
              checked={autoSendOnStop}
              onChange={(e) => setAutoSendOnStop(e.target.checked)}
              className="rounded border-outline-variant text-primary"
            />
            <span>Automatically send recorded incident clip to registered car owner when saved</span>
          </label>

          <div className="flex flex-wrap items-center gap-2">
            {!isRecording ? (
              <button
                type="button"
                onClick={startLiveRecording}
                className="flex-1 min-h-[44px] px-4 py-2 rounded bg-error text-on-error font-label text-[13px] font-semibold inline-flex items-center justify-center gap-2 hover:opacity-95"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  fiber_manual_record
                </span>
                <span>Start Dual Recording</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={stopAndSaveRecording}
                className="flex-1 min-h-[44px] px-4 py-2 rounded bg-secondary-accessible text-on-secondary-accessible font-label text-[13px] font-semibold inline-flex items-center justify-center gap-2 hover:opacity-95"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  stop_circle
                </span>
                <span>
                  {autoSendOnStop
                    ? `Stop, Save & Send (${formatDuration(recordSeconds)})`
                    : `Stop & Save Clip (${formatDuration(recordSeconds)})`}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={handleToggleWebcam}
              className={`min-h-[44px] px-3 py-2 rounded border font-label text-[12px] font-semibold inline-flex items-center gap-1.5 ${
                webcamActive
                  ? 'bg-primary-container text-on-primary-container border-primary'
                  : 'bg-surface text-on-surface border-outline-variant hover:bg-surface-canvas'
              }`}
            >
              <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                videocam
              </span>
              <span>{webcamActive ? 'Live Cam On' : 'Use Device Cam'}</span>
            </button>
          </div>
        </div>
      ) : (
        recording && (
          <div className="p-3.5 bg-surface flex flex-col gap-3">
            {/* Timeline Scrubber (when using synchronized dual still/HDR stream) */}
            {!recording.videoUrl && (
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setIsPlaying((p) => !p)}
                  className="w-9 h-9 rounded bg-primary text-on-primary inline-flex items-center justify-center shrink-0 hover:opacity-95"
                  aria-label={isPlaying ? 'Pause playback' : 'Play dual recording'}
                >
                  <span className="material-symbols-outlined text-[20px]">
                    {isPlaying ? 'pause' : 'play_arrow'}
                  </span>
                </button>
                <input
                  type="range"
                  min={0}
                  max={recording.durationSec}
                  value={playSecond}
                  onChange={(e) => setPlaySecond(Number(e.target.value))}
                  aria-label="Recording playback timeline"
                  className="flex-1 accent-primary"
                />
                <span className="font-mono text-[12px] text-on-surface-variant tabular-nums shrink-0">
                  {formatDuration(playSecond)} / {formatDuration(recording.durationSec)}
                </span>
              </div>
            )}

            <div className="bg-surface-canvas rounded border border-outline-variant p-3 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-title text-[13px] font-semibold text-on-surface">
                  Owner: {recording.ownerName} ({recording.ownerPhone})
                </p>
                <p className="font-mono text-[11px] text-on-surface-variant truncate">
                  {recording.evidenceUrl} · Clarity {recording.clarityScore}% · {recording.gpsCoords}
                </p>
              </div>

              <button
                type="button"
                onClick={() => sendBodyCamToOwner(recording.id)}
                className={`min-h-[38px] px-3.5 py-1.5 rounded font-label text-[12px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap ${
                  recording.sentToOwner
                    ? 'bg-surface-subtle text-primary hover:bg-primary-container'
                    : 'bg-secondary-accessible text-on-secondary-accessible hover:opacity-95'
                }`}
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  send
                </span>
                <span>
                  {recording.sentToOwner ? 'Resend Clip to Owner' : 'Send Recorded Incident to Owner'}
                </span>
              </button>
            </div>
          </div>
        )
      )}
    </div>
  );
};
