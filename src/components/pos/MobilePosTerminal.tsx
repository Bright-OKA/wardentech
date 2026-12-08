import React, { useState, useRef } from 'react';
import { useWarden, PosNavTab } from '../../context/WardenContext';
import {
  STITCH_IMAGES,
  INITIAL_NEARBY_VIOLATIONS,
  OsuZones,
  CONSOLIDATED_BANK_ACCOUNT,
  Ticket,
  FingerLabel,
} from '../../data/wardenData';
import { SafeImage } from '../SafeImage';
import { BiometricScannerPad } from '../BiometricScannerPad';
import { BodyCamDualPlayer } from '../BodyCamDualPlayer';
import { AlwaysOnBodyCamMonitor } from '../AlwaysOnBodyCamMonitor';

interface MobilePosTerminalProps {
  onSelectTicket: (ticket: Ticket) => void;
  embeddedInSplit?: boolean;
}

const SAMPLE_SCAN_PLATES = ['GR-4821-24', 'GW-9012-23', 'AS-7730-22', 'GE-3319-24', 'CR-1045-21'];

function formatTime(s: number) {
  const h = String(Math.floor(s / 3600)).padStart(2, '0');
  const m = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const sec = String(s % 60).padStart(2, '0');
  return `${h}:${m}:${sec}`;
}

export const MobilePosTerminal: React.FC<MobilePosTerminalProps> = ({
  onSelectTicket,
  embeddedInSplit = false,
}) => {
  const {
    posTab,
    setPosTab,
    setWorkspaceMode,
    patrolActive,
    togglePatrol,
    patrolSeconds,
    currentZone,
    setCurrentZone,
    posOnline,
    togglePosOnline,
    offlineQueueCount,
    syncOfflineQueue,
    wardens,
    assemblies,
    tickets,
    offences,
    gateLogs,
    scannedPlate,
    setScannedPlate,
    prefillOffenceCode,
    setPrefillOffenceCode,
    lookupVehicle,
    openCreateViolationForPlate,
    issueTicket,
    recordGateEvent,
    triggerEmergencyDispatch,
    signedInOfficerId,
    posAuthScreen,
    setPosAuthScreen,
    signInOfficer,
    signOutOfficer,
    registerWarden,
    enrollWardenFinger,
    removeWardenFinger,
    bodyCamRecordings,
    bodyCamActive,
    toggleBodyCam,
    sendBodyCamToOwner,
    showToast,
  } = useWarden();

  // Scan & OCR local states
  const [flashOn, setFlashOn] = useState(true);
  const [scanningAnim, setScanningAnim] = useState(false);
  const [plateDraft, setPlateDraft] = useState(scannedPlate);
  const [attachedPhotoPreview, setAttachedPhotoPreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Gate sheet modal state
  const [gateModalOpen, setGateModalOpen] = useState(false);
  const [gatePlate, setGatePlate] = useState('GE-3319-24');
  const [gateDirection, setGateDirection] = useState<'Entry' | 'Exit'>('Entry');
  const [gateFee, setGateFee] = useState('10');

  // Emergency dispatch confirmation modal
  const [sosConfirmOpen, setSosConfirmOpen] = useState(false);

  // Violation creation local state
  const [violationNotes, setViolationNotes] = useState('');
  const [ownerPhoneOverride, setOwnerPhoneOverride] = useState('');
  const [attachBodyCamOnCite, setAttachBodyCamOnCite] = useState(true);
  const [selectedPosClipId, setSelectedPosClipId] = useState<string | null>(null);

  // Mobile tickets tab filter
  const [ticketTabFilter, setTicketTabFilter] = useState<'All' | 'Paid' | 'Unpaid'>('All');

  // Officer Sign-in & POS Registration states
  const [authBadgeId, setAuthBadgeId] = useState(signedInOfficerId);
  const [authMethod, setAuthMethod] = useState<'fingerprint' | 'pin'>('fingerprint');
  const [authPin, setAuthPin] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);

  // POS Warden Registration form states
  const [regName, setRegName] = useState('');
  const [regAssemblyId, setRegAssemblyId] = useState(assemblies[0]?.id ?? 'ama');
  const [regZone, setRegZone] = useState('Zone 2 — Osu Oxford St');
  const [regShift, setRegShift] = useState('07:00 – 15:00');
  const [regPhone, setRegPhone] = useState('+233 24 ');
  const [regPin, setRegPin] = useState('2468');
  const [regEnrollFinger, setRegEnrollFinger] = useState(true);
  const [regFingerLabel, setRegFingerLabel] = useState<FingerLabel>('Right Thumb');
  const [regCapturedFinger, setRegCapturedFinger] = useState<{
    label: FingerLabel;
    qualityPct: number;
  } | null>(null);

  // POS Settings Fingerprint Enrollment drawer state
  const [settingsEnrollOpen, setSettingsEnrollOpen] = useState(false);
  const [settingsFingerLabel, setSettingsFingerLabel] = useState<FingerLabel>('Right Thumb');

  const officer = wardens.find((w) => w.id === signedInOfficerId) ?? wardens[0];
  const officerInitials = officer.name
    .replace(/^Ofc\.\s*/i, '')
    .split(/\s+/)
    .map((part) => part[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase();
  const verifiedVehicle = lookupVehicle(scannedPlate);
  const plateHistory = tickets.filter(
    (t) => t.plateNo.toUpperCase() === scannedPlate.trim().toUpperCase()
  );
  const overdueHistoryCount = plateHistory.filter((t) => t.status === 'Overdue').length;

  const officerTickets = tickets.filter((t) => t.wardenId === officer.id);
  const filteredOfficerTickets = officerTickets.filter((t) => {
    if (ticketTabFilter === 'Paid') return t.status === 'Paid';
    if (ticketTabFilter === 'Unpaid') return t.status !== 'Paid';
    return true;
  });

  const handleCapturePlate = () => {
    setScanningAnim(true);
    setTimeout(() => {
      const idx = SAMPLE_SCAN_PLATES.indexOf(scannedPlate.toUpperCase());
      const nextPlate = SAMPLE_SCAN_PLATES[(idx + 1) % SAMPLE_SCAN_PLATES.length];
      setScannedPlate(nextPlate);
      setPlateDraft(nextPlate);
      setScanningAnim(false);
      showToast(`OCR extracted ${nextPlate} (${lookupVehicle(nextPlate).matchConfidence}% match)`, 'success');
    }, 550);
  };

  const handleVerifyPlate = () => {
    const clean = plateDraft.trim().toUpperCase();
    if (!clean) return;
    setScannedPlate(clean);
    showToast(`DVLA record verified for ${clean}`, 'success');
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAttachedPhotoPreview(reader.result);
        showToast(`Evidence photo attached (${file.name})`, 'info');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleGateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!gatePlate.trim()) return;
    recordGateEvent(gatePlate, 'Osu Oxford Lot A', gateDirection, Number(gateFee) || 10);
    setGateModalOpen(false);
  };

  const handleIssueCitation = (collectNow: boolean) => {
    const created = issueTicket({
      plateNo: scannedPlate || 'GR-4821-24',
      offenceCode: prefillOffenceCode,
      zone: currentZone,
      collectNow,
      paymentChannel: collectNow ? 'Main Consolidated Bank Account' : undefined,
      notes: violationNotes,
      ownerPhoneOverride: ownerPhoneOverride.trim() || undefined,
      attachBodyCam: attachBodyCamOnCite,
      source: 'Mobile POS',
    });
    setViolationNotes('');
    setOwnerPhoneOverride('');
    onSelectTicket(created);
    setPosTab('tickets');
  };

  const navItems: Array<{ id: PosNavTab; label: string; icon: string }> = [
    { id: 'home', label: 'Home', icon: 'home' },
    { id: 'scan', label: 'Scan', icon: 'qr_code_scanner' },
    { id: 'bodycam', label: 'Body Cam', icon: 'videocam' },
    { id: 'violation', label: 'Cite', icon: 'add_circle' },
    { id: 'tickets', label: 'Tickets', icon: 'receipt_long' },
    { id: 'settings', label: 'Setup', icon: 'settings' },
  ];

  const handlePinSignIn = (e: React.FormEvent) => {
    e.preventDefault();
    const res = signInOfficer(authBadgeId, 'pin', authPin);
    if (!res.ok) {
      setAuthError(res.error ?? 'Authentication failed.');
    } else {
      setAuthError(null);
      setAuthPin('');
    }
  };

  const handlePosRegisterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!regName.trim()) return;
    const cleanPin = regPin.replace(/\D/g, '').slice(0, 4).padEnd(4, '0');
    const created = registerWarden({
      name: regName.trim(),
      assemblyId: regAssemblyId,
      zone: regZone.trim(),
      shift: regShift,
      phone: regPhone.trim(),
      pinCode: cleanPin,
      initialFinger: regEnrollFinger ? regCapturedFinger : null,
    });
    signInOfficer(created.id, 'pin', created.pinCode);
    setAuthBadgeId(created.id);
    setRegName('');
    setRegCapturedFinger(null);
  };

  const selectedSignInOfficer =
    wardens.find((w) => w.id.toUpperCase() === authBadgeId.trim().toUpperCase()) ?? wardens[0];

  if (posAuthScreen === 'signin') {
    return (
      <div
        className={`flex flex-col bg-surface-canvas mx-auto relative overflow-hidden ${
          embeddedInSplit
            ? 'w-full max-w-[430px] h-[820px] rounded-xl border border-outline-variant shadow-lg'
            : 'h-[calc(100dvh-45px)] sm:h-[820px] w-full max-w-[430px] sm:rounded-xl sm:border sm:border-outline-variant shadow-[0_0_40px_rgba(11,28,48,0.08)]'
        }`}
      >
        <header className="bg-primary text-on-primary px-5 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded bg-white/15 inline-flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                local_police
              </span>
            </span>
            <div>
              <h1 className="font-headline text-[19px] font-bold leading-tight">
                Officer Sign-In
              </h1>
              <p className="font-body text-[12px] text-on-primary/85">
                Warden Tech Mobile POS Terminal
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setPosAuthScreen('none')}
            className="min-h-[34px] px-2.5 py-1 rounded bg-white/15 text-on-primary font-label text-[12px] font-semibold hover:bg-white/25"
          >
            Resume
          </button>
        </header>

        <AlwaysOnBodyCamMonitor variant="strip" />

        <main className="flex-1 p-4 overflow-y-auto flex flex-col gap-4">
          <section className="bg-surface rounded-md border border-outline-variant p-4 flex flex-col gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-[12px] font-semibold text-on-surface-variant uppercase">
                Select Officer Badge
              </span>
              <select
                value={authBadgeId}
                onChange={(e) => {
                  setAuthBadgeId(e.target.value);
                  setAuthError(null);
                }}
                className="min-h-[44px] px-3 rounded bg-surface-canvas border border-outline-variant font-body text-[14px] font-semibold focus:border-primary focus:outline-none"
              >
                {wardens.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.id} — {w.name} ({w.fingerprintStatus})
                  </option>
                ))}
              </select>
            </label>

            {selectedSignInOfficer && (
              <div className="bg-surface-canvas rounded border border-outline-variant p-3 flex items-center justify-between gap-2 text-[12px]">
                <div>
                  <p className="font-title font-semibold text-on-surface">
                    {selectedSignInOfficer.assemblyName}
                  </p>
                  <p className="font-body text-on-surface-variant">
                    {selectedSignInOfficer.zone} · Shift {selectedSignInOfficer.shift}
                  </p>
                </div>
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full font-label text-[11px] font-semibold shrink-0 ${
                    selectedSignInOfficer.fingerprintStatus === 'Verified'
                      ? 'bg-success-container text-on-success-container'
                      : selectedSignInOfficer.fingerprintStatus === 'Pending Enrollment'
                      ? 'bg-warning-container text-on-warning-container'
                      : 'bg-error-container text-on-error-container'
                  }`}
                >
                  {selectedSignInOfficer.fingerprintStatus}
                </span>
              </div>
            )}

            {/* Auth Method Toggle */}
            <div className="grid grid-cols-2 rounded bg-surface-canvas border border-outline-variant p-1">
              <button
                type="button"
                onClick={() => {
                  setAuthMethod('fingerprint');
                  setAuthError(null);
                }}
                className={`min-h-[38px] rounded font-label text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                  authMethod === 'fingerprint'
                    ? 'bg-primary text-on-primary'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  fingerprint
                </span>
                <span>Fingerprint</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMethod('pin');
                  setAuthError(null);
                }}
                className={`min-h-[38px] rounded font-label text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                  authMethod === 'pin'
                    ? 'bg-primary text-on-primary'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  pin
                </span>
                <span>4-Digit PIN</span>
              </button>
            </div>

            {authError && (
              <div
                role="alert"
                className="rounded bg-error-container text-on-error-container px-3 py-2.5 font-body text-[13px] font-semibold flex items-start gap-2"
              >
                <span className="material-symbols-outlined text-[18px] shrink-0 mt-0.5">
                  error
                </span>
                <span>{authError}</span>
              </div>
            )}

            {authMethod === 'fingerprint' ? (
              <BiometricScannerPad
                mode="verify"
                compact
                label={`Verify ${selectedSignInOfficer?.name ?? 'Officer'}`}
                helperText="Place enrolled finger on Sunmi optical sensor to unlock shift"
                onComplete={() => {
                  const res = signInOfficer(authBadgeId, 'fingerprint');
                  if (!res.ok) {
                    setAuthError(res.error ?? 'Fingerprint verification failed.');
                  } else {
                    setAuthError(null);
                  }
                }}
              />
            ) : (
              <form onSubmit={handlePinSignIn} className="flex flex-col gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-[12px] font-semibold text-on-surface-variant">
                    Enter 4-Digit Officer PIN (Demo PIN: {selectedSignInOfficer?.pinCode})
                  </span>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    required
                    value={authPin}
                    onChange={(e) => {
                      setAuthPin(e.target.value.replace(/\D/g, '').slice(0, 4));
                      setAuthError(null);
                    }}
                    placeholder="••••"
                    className="min-h-[48px] px-4 rounded bg-surface-canvas border border-outline-variant font-mono text-[20px] tracking-[0.5em] text-center focus:border-primary focus:outline-none"
                  />
                </label>

                <div className="grid grid-cols-3 gap-2">
                  {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'CLR', '0', 'DEL'].map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        setAuthError(null);
                        if (key === 'CLR') setAuthPin('');
                        else if (key === 'DEL') setAuthPin((p) => p.slice(0, -1));
                        else if (authPin.length < 4) setAuthPin((p) => p + key);
                      }}
                      className="min-h-[44px] rounded bg-surface-canvas border border-outline-variant font-mono text-[15px] font-semibold text-on-surface hover:bg-surface-subtle active:scale-95 transition-transform"
                    >
                      {key}
                    </button>
                  ))}
                </div>

                <button
                  type="submit"
                  className="w-full min-h-[48px] rounded bg-secondary-accessible text-on-secondary-accessible font-label text-[14px] font-semibold inline-flex items-center justify-center gap-2 hover:opacity-95"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    login
                  </span>
                  <span>Sign In with Officer PIN</span>
                </button>
              </form>
            )}
          </section>

          <section className="bg-surface rounded-md border border-outline-variant p-4 flex flex-col gap-2.5">
            <p className="font-body text-[13px] text-on-surface-variant">
              New field officer onboarding for shift patrol?
            </p>
            <button
              type="button"
              onClick={() => {
                setAuthError(null);
                setPosAuthScreen('register');
              }}
              className="w-full min-h-[44px] px-4 rounded bg-surface-subtle text-primary font-label text-[14px] font-semibold inline-flex items-center justify-center gap-2 hover:bg-primary-container transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                person_add
              </span>
              <span>Register New Warden</span>
            </button>
          </section>
        </main>
      </div>
    );
  }

  if (posAuthScreen === 'register') {
    return (
      <div
        className={`flex flex-col bg-surface-canvas mx-auto relative overflow-hidden ${
          embeddedInSplit
            ? 'w-full max-w-[430px] h-[820px] rounded-xl border border-outline-variant shadow-lg'
            : 'h-[calc(100dvh-45px)] sm:h-[820px] w-full max-w-[430px] sm:rounded-xl sm:border sm:border-outline-variant shadow-[0_0_40px_rgba(11,28,48,0.08)]'
        }`}
      >
        <header className="bg-primary text-on-primary px-4 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setPosAuthScreen('signin')}
              aria-label="Back to Officer Sign-In"
              className="w-9 h-9 rounded bg-white/15 inline-flex items-center justify-center hover:bg-white/25"
            >
              <span className="material-symbols-outlined text-[20px]">arrow_back</span>
            </button>
            <div>
              <h1 className="font-headline text-[18px] font-bold leading-tight">
                Warden Registration
              </h1>
              <p className="font-body text-[12px] text-on-primary/85">
                Onboard officer &amp; enroll fingerprint
              </p>
            </div>
          </div>
        </header>

        <AlwaysOnBodyCamMonitor variant="strip" />

        <main className="flex-1 p-4 overflow-y-auto">
          <form onSubmit={handlePosRegisterSubmit} className="flex flex-col gap-4">
            <div className="bg-surface rounded-md border border-outline-variant p-4 flex flex-col gap-3">
              <label className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-semibold text-on-surface-variant">
                  Officer Full Name *
                </span>
                <input
                  type="text"
                  required
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="e.g. Isaac Owusu"
                  className="min-h-[44px] px-3 rounded bg-surface-canvas border border-outline-variant font-body text-[14px] focus:border-primary focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-semibold text-on-surface-variant">
                  Assigned Assembly
                </span>
                <select
                  value={regAssemblyId}
                  onChange={(e) => setRegAssemblyId(e.target.value)}
                  className="min-h-[44px] px-3 rounded bg-surface-canvas border border-outline-variant font-body text-[14px] focus:border-primary focus:outline-none"
                >
                  {assemblies.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-[12px] font-semibold text-on-surface-variant">
                    Beat Zone
                  </span>
                  <input
                    type="text"
                    required
                    value={regZone}
                    onChange={(e) => setRegZone(e.target.value)}
                    className="min-h-[44px] px-3 rounded bg-surface-canvas border border-outline-variant font-body text-[13px] focus:border-primary focus:outline-none"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-[12px] font-semibold text-on-surface-variant">
                    4-Digit PIN *
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    required
                    value={regPin}
                    onChange={(e) => setRegPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    className="min-h-[44px] px-3 rounded bg-surface-canvas border border-outline-variant font-mono text-[14px] tracking-widest focus:border-primary focus:outline-none"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-[12px] font-semibold text-on-surface-variant">
                    Phone Number
                  </span>
                  <input
                    type="tel"
                    required
                    value={regPhone}
                    onChange={(e) => setRegPhone(e.target.value)}
                    className="min-h-[44px] px-3 rounded bg-surface-canvas border border-outline-variant font-mono text-[13px] focus:border-primary focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-[12px] font-semibold text-on-surface-variant">
                    Duty Shift
                  </span>
                  <select
                    value={regShift}
                    onChange={(e) => setRegShift(e.target.value)}
                    className="min-h-[44px] px-2.5 rounded bg-surface-canvas border border-outline-variant font-body text-[13px]"
                  >
                    <option value="07:00 – 15:00">07:00 – 15:00</option>
                    <option value="08:00 – 16:00">08:00 – 16:00</option>
                    <option value="14:00 – 22:00">14:00 – 22:00</option>
                  </select>
                </label>
              </div>
            </div>

            <div className="bg-surface rounded-md border border-outline-variant p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="font-headline text-[15px] font-bold text-on-surface">
                  Fingerprint Enrollment
                </span>
                <label className="inline-flex items-center gap-1.5 font-label text-[12px] font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={regEnrollFinger}
                    onChange={(e) => {
                      setRegEnrollFinger(e.target.checked);
                      if (!e.target.checked) setRegCapturedFinger(null);
                    }}
                  />
                  <span>Enroll Now</span>
                </label>
              </div>

              {regEnrollFinger ? (
                <BiometricScannerPad
                  mode="enroll"
                  compact
                  selectedFinger={regFingerLabel}
                  onSelectFinger={(f) => {
                    setRegFingerLabel(f);
                    setRegCapturedFinger(null);
                  }}
                  onComplete={(qualityPct) =>
                    setRegCapturedFinger({ label: regFingerLabel, qualityPct })
                  }
                />
              ) : (
                <p className="font-body text-[12px] text-on-surface-variant">
                  Officer can enroll fingerprint later via Fingerprint Management.
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={regEnrollFinger && !regCapturedFinger}
              className="w-full min-h-[48px] px-4 py-2 rounded bg-secondary-accessible text-on-secondary-accessible font-label text-[14px] font-semibold inline-flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                how_to_reg
              </span>
              <span>
                {regEnrollFinger && !regCapturedFinger
                  ? 'Capture Fingerprint to Register'
                  : 'Register & Sign In to POS'}
              </span>
            </button>
          </form>
        </main>
      </div>
    );
  }

  return (
    <div
      className={`flex flex-col bg-surface-canvas mx-auto relative overflow-hidden ${
        embeddedInSplit
          ? 'w-full max-w-[430px] h-[820px] rounded-xl border border-outline-variant shadow-lg'
          : 'h-[calc(100dvh-45px)] sm:h-[820px] w-full max-w-[430px] sm:rounded-xl sm:border sm:border-outline-variant shadow-[0_0_40px_rgba(11,28,48,0.08)]'
      }`}
    >
      {/* Top Officer & Connectivity Header */}
      <header className="bg-primary text-on-primary px-4 py-3 shadow-[0_2px_8px_rgba(11,28,48,0.08)] shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <SafeImage
              src={officer.id === 'WT-4092' ? STITCH_IMAGES.officerKwame : ''}
              alt={officer.name}
              fallbackText={officerInitials || 'WT'}
              className="w-10 h-10 rounded-full object-cover border border-on-primary/30 shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-headline text-[17px] leading-[22px] font-bold text-on-primary truncate">
                  {officer.name}
                </span>
              </div>
              <p className="font-body text-[12px] leading-[16px] font-semibold text-on-primary/85 truncate">
                ID: {officer.id} · {officer.assemblyName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              id="sync-status-btn"
              type="button"
              onClick={togglePosOnline}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface text-on-surface font-label text-[12px] font-semibold shrink-0 hover:bg-surface-subtle transition-colors"
              aria-label={posOnline ? 'Connection status: Online and synced' : 'Connection status: Offline mode'}
            >
              <span
                role="status"
                aria-label={posOnline ? 'Online' : 'Offline'}
                className={`inline-block w-[8px] h-[8px] rounded-full ${
                  posOnline ? 'bg-secondary' : 'bg-warning'
                }`}
              />
              <span>{posOnline ? 'Online' : 'Offline'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthBadgeId(officer.id);
                signOutOfficer();
              }}
              aria-label="Lock POS and open Officer Sign-In"
              title="Lock / Switch Officer"
              className="w-8 h-8 rounded-full bg-white/15 text-on-primary inline-flex items-center justify-center hover:bg-white/25 transition-colors"
            >
              <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                lock
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Always-On Dual Body Camera Strip (Visible Across All POS Tabs) */}
      <AlwaysOnBodyCamMonitor variant="strip" onOpenFull={() => setPosTab('bodycam')} />

      {/* Main Scrollable POS Workspace */}
      <main className="flex-1 px-4 py-4 flex flex-col gap-4 overflow-y-auto pb-4">
        {/* HOME TAB: Patrol Mode */}
        {posTab === 'home' && (
          <>
            {/* Active Patrol Session Card */}
            <article className="bg-surface rounded-md border border-outline-variant p-4 shadow-[0_2px_8px_rgba(11,28,48,0.05)] flex flex-col gap-3">
              <header className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-label text-[12px] font-semibold text-on-surface-variant uppercase">
                    Patrol Mode
                  </p>
                  <h1 className="font-headline text-[22px] leading-[28px] font-bold text-on-surface">
                    {currentZone}
                  </h1>
                </div>
                <span
                  role="status"
                  className={`inline-flex items-center gap-1 px-3 py-1 rounded-full font-label text-[12px] font-semibold shrink-0 ${
                    patrolActive
                      ? 'bg-success-container text-on-success-container'
                      : 'bg-warning-container text-on-warning-container'
                  }`}
                >
                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                    my_location
                  </span>
                  <span>{patrolActive ? 'Active Patrol' : 'Paused'}</span>
                </span>
              </header>

              <div className="grid grid-cols-2 gap-3 bg-surface-canvas rounded p-3 border border-outline-variant">
                <div>
                  <span className="font-label text-[12px] font-semibold text-on-surface-variant block">
                    Session Duration
                  </span>
                  <span className="font-mono text-[14px] font-semibold text-on-surface tabular-nums">
                    {formatTime(patrolSeconds)}
                  </span>
                </div>
                <div>
                  <span className="font-label text-[12px] font-semibold text-on-surface-variant block">
                    Simulated GPS
                  </span>
                  <span className="font-mono text-[12px] font-medium text-primary tabular-nums">
                    5.5600°N, 0.2057°W
                  </span>
                </div>
              </div>

              <footer className="flex items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setGateModalOpen(true)}
                  className="flex-1 inline-flex items-center justify-center gap-2 min-h-[48px] px-3 py-2 rounded bg-primary text-on-primary font-label text-[14px] font-semibold transition-opacity hover:opacity-95"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    videocam
                  </span>
                  <span>Record Gate</span>
                </button>

                <button
                  type="button"
                  onClick={togglePatrol}
                  className={`inline-flex items-center justify-center gap-1 min-h-[48px] px-4 py-2 rounded font-label text-[14px] font-semibold transition-colors ${
                    patrolActive
                      ? 'bg-surface text-error border border-outline-variant hover:bg-error-container/30'
                      : 'bg-secondary-accessible text-on-secondary-accessible hover:opacity-95'
                  }`}
                >
                  <span>{patrolActive ? 'End Patrol' : 'Start Patrol'}</span>
                </button>
              </footer>
            </article>

            {/* Daily Enforcement Statistics */}
            <section aria-labelledby="daily-stats-heading" className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h2 id="daily-stats-heading" className="font-headline text-[18px] font-bold text-on-surface">
                  Daily Enforcement Stats
                </h2>
                <span className="font-label text-[12px] font-semibold text-on-surface-variant">
                  Shift: {officer.shift}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="bg-surface rounded-md border border-outline-variant p-3 flex flex-col gap-0.5">
                  <span className="font-label text-[12px] font-semibold text-on-surface-variant">
                    Tickets
                  </span>
                  <span className="font-headline text-[28px] leading-[34px] font-extrabold text-primary tabular-nums">
                    {officer.ticketsToday}
                  </span>
                  <span className="font-label text-[12px] font-semibold text-on-surface-variant">
                    Issued today
                  </span>
                </div>
                <div className="bg-surface rounded-md border border-outline-variant p-3 flex flex-col gap-0.5">
                  <span className="font-label text-[12px] font-semibold text-on-surface-variant">
                    Collected
                  </span>
                  <span className="font-headline text-[22px] leading-[34px] font-bold text-secondary-accessible tabular-nums">
                    {officer.collectedGhs.toLocaleString()}
                  </span>
                  <span className="font-label text-[12px] font-semibold text-on-surface-variant">
                    GHS paid
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (offlineQueueCount > 0 && posOnline) {
                      syncOfflineQueue();
                    } else if (!posOnline) {
                      togglePosOnline();
                    }
                  }}
                  className="bg-surface rounded-md border border-outline-variant p-3 flex flex-col gap-0.5 text-left hover:bg-surface-canvas transition-colors"
                >
                  <span className="font-label text-[12px] font-semibold text-on-surface-variant">
                    Offline
                  </span>
                  <span
                    className={`font-headline text-[28px] leading-[34px] font-extrabold tabular-nums ${
                      offlineQueueCount > 0 ? 'text-warning' : 'text-on-surface'
                    }`}
                  >
                    {offlineQueueCount}
                  </span>
                  <span className="font-label text-[12px] font-semibold text-on-surface-variant">
                    {offlineQueueCount > 0 ? 'Tap to sync' : 'Queue synced'}
                  </span>
                </button>
              </div>
            </section>

            {/* Quick Field Actions */}
            <section aria-labelledby="quick-actions-heading" className="flex flex-col gap-2">
              <h2 id="quick-actions-heading" className="font-headline text-[18px] font-bold text-on-surface">
                Field Operations
              </h2>

              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={() => setPosTab('scan')}
                  className="bg-surface rounded-md border border-outline-variant p-3 flex items-center justify-between gap-3 text-left transition-colors hover:bg-surface-subtle"
                >
                  <div className="flex items-center gap-3">
                    <span className="w-[44px] h-[44px] rounded bg-primary-container text-on-primary-container inline-flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                        document_scanner
                      </span>
                    </span>
                    <div>
                      <h3 className="font-title text-[16px] font-semibold text-on-surface">
                        Plate Scan &amp; OCR
                      </h3>
                      <p className="font-body text-[14px] text-on-surface-variant">
                        Simulated camera OCR &amp; history lookup
                      </p>
                    </div>
                  </div>
                  <span className="material-symbols-outlined text-on-surface-variant" aria-hidden="true">
                    chevron_right
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setPosTab('bodycam')}
                  className="bg-surface rounded-md border border-outline-variant p-3 flex items-center justify-between gap-3 text-left transition-colors hover:bg-surface-subtle"
                >
                  <div className="flex items-center gap-3">
                    <span className="w-[44px] h-[44px] rounded bg-error-container text-on-error-container inline-flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                        videocam
                      </span>
                    </span>
                    <div>
                      <h3 className="font-title text-[16px] font-semibold text-on-surface">
                        Dual Body Camera ({bodyCamActive ? '1080p60 HDR' : 'Standby'})
                      </h3>
                      <p className="font-body text-[14px] text-on-surface-variant">
                        Record Incident &amp; Warden · Send to car owner
                      </p>
                    </div>
                  </div>
                  <span className="material-symbols-outlined text-on-surface-variant" aria-hidden="true">
                    chevron_right
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setPosTab('violation')}
                  className="bg-surface rounded-md border border-outline-variant p-3 flex items-center justify-between gap-3 text-left transition-colors hover:bg-surface-subtle"
                >
                  <div className="flex items-center gap-3">
                    <span className="w-[44px] h-[44px] rounded bg-secondary-container text-on-secondary-container inline-flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                        receipt_long
                      </span>
                    </span>
                    <div>
                      <h3 className="font-title text-[16px] font-semibold text-on-surface">
                        Create Violation Ticket
                      </h3>
                      <p className="font-body text-[14px] text-on-surface-variant">
                        Issue citation, thermal print &amp; SMS
                      </p>
                    </div>
                  </div>
                  <span className="material-symbols-outlined text-on-surface-variant" aria-hidden="true">
                    chevron_right
                  </span>
                </button>
              </div>
            </section>

            {/* Nearby Reported Violations */}
            <section aria-labelledby="nearby-heading" className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <h2 id="nearby-heading" className="font-headline text-[18px] font-bold text-on-surface">
                  Nearby Reported Violations
                </h2>
                <span className="font-label text-[12px] font-semibold text-primary">
                  Within 400m
                </span>
              </div>

              <div className="bg-surface rounded-md border border-outline-variant divide-y divide-outline-variant">
                {INITIAL_NEARBY_VIOLATIONS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setScannedPlate(item.plateNo);
                      setPlateDraft(item.plateNo);
                      setPrefillOffenceCode(item.offenceCode);
                      setPosTab('scan');
                    }}
                    className="w-full p-3 flex items-center justify-between gap-3 text-left hover:bg-surface-canvas transition-colors"
                  >
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[14px] font-semibold text-on-surface">
                          {item.plateNo}
                        </span>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full font-label text-[12px] font-semibold ${
                            item.severity === 'warning'
                              ? 'bg-warning-container text-on-warning-container'
                              : 'bg-error-container text-on-error-container'
                          }`}
                        >
                          {item.badgeLabel}
                        </span>
                      </div>
                      <p className="font-body text-[14px] text-on-surface-variant">
                        {item.location} · {item.distanceMeters}m away · {item.timeAgo}
                      </p>
                    </div>
                    <span className="material-symbols-outlined text-on-surface-variant" aria-hidden="true">
                      chevron_right
                    </span>
                  </button>
                ))}
              </div>
            </section>

            {/* Recent Gate Logs if any recorded */}
            {gateLogs.length > 0 && (
              <section className="flex flex-col gap-2">
                <h2 className="font-headline text-[15px] font-bold text-on-surface">
                  Recent Gate Logs
                </h2>
                <div className="bg-surface rounded-md border border-outline-variant divide-y divide-outline-variant">
                  {gateLogs.slice(0, 3).map((g) => (
                    <div key={g.id} className="px-3 py-2.5 flex items-center justify-between text-[13px]">
                      <div>
                        <span className="font-mono font-semibold text-on-surface">{g.plateNo}</span>
                        <span className="text-on-surface-variant ml-2">
                          {g.gateName} · {g.direction}
                        </span>
                      </div>
                      <span className="font-mono text-secondary-accessible font-semibold tabular-nums">
                        GHS {g.feeGhs.toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Emergency Assistance Button */}
            <section className="pt-1">
              <button
                type="button"
                onClick={() => setSosConfirmOpen(true)}
                className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-2 rounded bg-error text-on-error font-label text-[14px] font-semibold hover:opacity-95 transition-opacity"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  sos
                </span>
                <span>Emergency Dispatch Assistance</span>
              </button>
            </section>
          </>
        )}

        {/* SCAN TAB: Plate Scan & OCR */}
        {posTab === 'scan' && (
          <>
            <div className="flex items-center justify-between gap-2">
              <div>
                <h1 className="font-headline text-[22px] leading-[28px] font-bold text-on-surface">
                  Plate Scan &amp; OCR
                </h1>
                <p className="font-body text-[14px] text-on-surface-variant">
                  Simulated camera OCR &amp; vehicle lookup
                </p>
              </div>
              <span
                role="status"
                className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-success-container text-on-success-container font-label text-[12px] font-semibold shrink-0"
              >
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                  check_circle
                </span>
                <span>{verifiedVehicle.matchConfidence}% Match</span>
              </span>
            </div>

            {/* Simulated Camera Viewfinder Card */}
            <section
              aria-label="Camera OCR Viewfinder"
              className="bg-surface rounded-md border border-outline-variant overflow-hidden shadow-[0_2px_8px_rgba(11,28,48,0.05)]"
            >
              <div className="relative aspect-video bg-on-surface overflow-hidden">
                <SafeImage
                  src={attachedPhotoPreview || STITCH_IMAGES.scannedPlateCar}
                  alt="Vehicle rear license plate in camera viewfinder"
                  fallbackText="OCR VIEWFINDER"
                  className={`w-full h-full object-cover transition-all duration-200 ${
                    flashOn ? 'brightness-105' : 'brightness-75'
                  }`}
                />
                <div className="absolute inset-0 bg-gradient-to-b from-on-surface/60 via-transparent to-on-surface/70 pointer-events-none" />

                {/* Top Viewfinder Pill */}
                <div className="absolute top-3 left-3 right-3 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-on-surface/80 text-surface font-label text-[12px] font-semibold">
                    <span className="material-symbols-outlined text-[14px] text-secondary" aria-hidden="true">
                      photo_camera
                    </span>
                    <span>{scanningAnim ? 'Scanning Plate...' : 'Simulated OCR'}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setFlashOn((f) => !f)}
                    aria-label="Toggle camera flash"
                    className={`inline-flex items-center justify-center w-9 h-9 rounded-full transition-colors ${
                      flashOn ? 'bg-primary text-on-primary' : 'bg-on-surface/80 text-surface'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      {flashOn ? 'flash_on' : 'flash_off'}
                    </span>
                  </button>
                </div>

                {/* Center OCR Targeting Frame */}
                <div
                  className={`absolute inset-x-8 top-1/2 -translate-y-1/2 h-14 border-2 rounded flex items-center justify-center pointer-events-none transition-colors ${
                    scanningAnim
                      ? 'border-primary bg-primary/20'
                      : 'border-secondary bg-secondary/10'
                  }`}
                >
                  <span className="font-mono text-[14px] font-semibold text-surface bg-on-surface/85 px-3 py-1 rounded tracking-wider">
                    {plateDraft.toUpperCase() || '—'}
                  </span>
                </div>
              </div>

              <div className="p-3 flex items-center justify-between gap-3 bg-surface">
                <button
                  type="button"
                  onClick={handleCapturePlate}
                  disabled={scanningAnim}
                  className="flex-1 inline-flex items-center justify-center gap-2 min-h-[48px] px-3 py-2 rounded bg-primary text-on-primary font-label text-[14px] font-semibold hover:opacity-95 disabled:opacity-70"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    qr_code_scanner
                  </span>
                  <span>{scanningAnim ? 'Reading...' : 'Capture Plate'}</span>
                </button>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[48px] px-3 py-2 rounded bg-surface text-primary border border-outline-variant font-label text-[14px] font-semibold hover:bg-surface-subtle"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    add_a_photo
                  </span>
                  <span>Add Photo</span>
                </button>
              </div>
            </section>

            {/* Extracted Plate & Manual Correction */}
            <section
              aria-labelledby="ocr-result-heading"
              className="bg-surface rounded-md border border-outline-variant p-4 flex flex-col gap-3"
            >
              <div className="flex items-center justify-between">
                <h2 id="ocr-result-heading" className="font-headline text-[18px] font-bold text-on-surface">
                  Extracted Plate Number
                </h2>
                <span className="font-label text-[12px] font-semibold text-primary">Editable</span>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-[14px] font-semibold text-on-surface">
                  Vehicle Registration Number
                </span>
                <div className="flex items-center gap-2">
                  <input
                    id="plate-input"
                    type="text"
                    value={plateDraft}
                    onChange={(e) => setPlateDraft(e.target.value.toUpperCase())}
                    aria-describedby="plate-hint"
                    className="flex-1 min-h-[48px] px-3 py-2 rounded bg-surface-canvas text-on-surface border border-outline-variant font-mono text-[14px] font-semibold uppercase focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleVerifyPlate}
                    className="min-h-[48px] px-4 py-2 rounded bg-secondary-accessible text-on-secondary-accessible font-label text-[14px] font-semibold hover:opacity-95 shrink-0"
                  >
                    Verify
                  </button>
                </div>
                <span id="plate-hint" className="font-label text-[12px] font-semibold text-on-surface-variant">
                  Correct any OCR character before saving or issuing a ticket
                </span>
              </label>
            </section>

            {/* Authorized Vehicle Registration Details */}
            <section
              aria-labelledby="vehicle-details-heading"
              className="bg-surface rounded-md border border-outline-variant p-4 flex flex-col gap-3"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 id="vehicle-details-heading" className="font-headline text-[18px] font-bold text-on-surface">
                  Vehicle Registration
                </h2>
                <span className="font-label text-[12px] font-semibold text-secondary-accessible">
                  DVLA Synced
                </span>
              </div>

              <dl className="grid grid-cols-2 gap-3 bg-surface-canvas rounded p-3 border border-outline-variant">
                <div>
                  <dt className="font-label text-[12px] font-semibold text-on-surface-variant">
                    Make &amp; Model
                  </dt>
                  <dd className="font-title text-[16px] font-semibold text-on-surface">
                    {verifiedVehicle.makeModel}
                  </dd>
                </div>
                <div>
                  <dt className="font-label text-[12px] font-semibold text-on-surface-variant">
                    Color &amp; Class
                  </dt>
                  <dd className="font-title text-[16px] font-semibold text-on-surface">
                    {verifiedVehicle.colorClass}
                  </dd>
                </div>
                <div>
                  <dt className="font-label text-[12px] font-semibold text-on-surface-variant">
                    Roadworthy
                  </dt>
                  <dd
                    className={`font-label text-[14px] font-semibold ${
                      verifiedVehicle.roadworthyValid ? 'text-secondary-accessible' : 'text-error'
                    }`}
                  >
                    {verifiedVehicle.roadworthy}
                  </dd>
                </div>
                <div>
                  <dt className="font-label text-[12px] font-semibold text-on-surface-variant">
                    Insurance
                  </dt>
                  <dd
                    className={`font-label text-[14px] font-semibold ${
                      verifiedVehicle.insuranceActive ? 'text-secondary-accessible' : 'text-warning'
                    }`}
                  >
                    {verifiedVehicle.insurance}
                  </dd>
                </div>
                <div className="col-span-2 pt-2 border-t border-outline-variant flex items-center justify-between gap-2">
                  <div>
                    <dt className="font-label text-[12px] font-semibold text-on-surface-variant">
                      Registered Owner (SMS Alert)
                    </dt>
                    <dd className="font-title text-[14px] font-semibold text-on-surface">
                      {verifiedVehicle.ownerName}
                    </dd>
                  </div>
                  <span className="font-mono text-[12px] font-semibold text-primary tabular-nums">
                    {verifiedVehicle.ownerPhone}
                  </span>
                </div>
              </dl>
            </section>

            {/* Previous Violations History */}
            <section
              aria-labelledby="prior-violations-heading"
              className="bg-surface rounded-md border border-outline-variant p-4 flex flex-col gap-3"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 id="prior-violations-heading" className="font-headline text-[18px] font-bold text-on-surface">
                  Previous Violations
                </h2>
                <span
                  className={`inline-flex items-center px-3 py-1 rounded-full font-label text-[12px] font-semibold ${
                    overdueHistoryCount > 0
                      ? 'bg-error-container text-on-error-container'
                      : 'bg-success-container text-on-success-container'
                  }`}
                >
                  {overdueHistoryCount > 0 ? `${overdueHistoryCount} Overdue` : 'Clear Record'}
                </span>
              </div>

              {plateHistory.length === 0 ? (
                <p className="font-body text-[14px] text-on-surface-variant py-2 border-t border-outline-variant">
                  No prior enforcement citations found for {verifiedVehicle.plateNo}.
                </p>
              ) : (
                <div className="divide-y divide-outline-variant border-t border-outline-variant">
                  {plateHistory.map((hist) => (
                    <button
                      key={hist.id}
                      type="button"
                      onClick={() => onSelectTicket(hist)}
                      className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:bg-surface-canvas"
                    >
                      <div>
                        <p className="font-mono text-[12px] font-medium text-primary tabular-nums">
                          {hist.id}
                        </p>
                        <p className="font-body text-[14px] text-on-surface-variant">
                          {hist.offenceTitle}
                        </p>
                      </div>
                      <span
                        className={`inline-flex items-center px-3 py-1 rounded-full font-label text-[12px] font-semibold shrink-0 ${
                          hist.status === 'Paid'
                            ? 'bg-success-container text-on-success-container'
                            : hist.status === 'Pending Payment'
                            ? 'bg-warning-container text-on-warning-container'
                            : 'bg-error-container text-on-error-container'
                        }`}
                      >
                        {hist.status}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </section>

            {/* Primary Flow Action */}
            <section className="pt-1">
              <button
                type="button"
                onClick={() => openCreateViolationForPlate(verifiedVehicle.plateNo)}
                className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-2 rounded bg-primary text-on-primary font-label text-[14px] font-semibold hover:opacity-95 transition-opacity"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  receipt_long
                </span>
                <span>Create Violation for {verifiedVehicle.plateNo}</span>
              </button>
            </section>
          </>
        )}

        {/* BODY CAMERA TAB: Dual-Lens Incident & Warden Recorder */}
        {posTab === 'bodycam' && (
          <>
            <div className="flex items-center justify-between gap-2">
              <div>
                <h1 className="font-headline text-[22px] leading-[28px] font-bold text-on-surface">
                  Dual-Lens Body Camera
                </h1>
                <p className="font-body text-[13px] text-on-surface-variant">
                  Sharp 1080p60 HDR recording of Incident &amp; Warden
                </p>
              </div>
              <button
                type="button"
                onClick={toggleBodyCam}
                className={`min-h-[36px] px-3 py-1 rounded-full font-label text-[12px] font-semibold shrink-0 ${
                  bodyCamActive
                    ? 'bg-success-container text-on-success-container'
                    : 'bg-surface text-on-surface-variant border border-outline-variant'
                }`}
              >
                {bodyCamActive ? 'HDR Armed' : 'Standby'}
              </button>
            </div>

            <BodyCamDualPlayer
              mode="live"
              compact
              defaultPlate={scannedPlate}
              onClipSaved={(rec) => setSelectedPosClipId(rec.id)}
            />

            {selectedPosClipId && (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <h2 className="font-headline text-[16px] font-bold text-on-surface">
                    Recorded Clip Preview
                  </h2>
                  <button
                    type="button"
                    onClick={() => setSelectedPosClipId(null)}
                    className="font-label text-[12px] font-semibold text-primary hover:underline"
                  >
                    Close Preview
                  </button>
                </div>
                <BodyCamDualPlayer
                  mode="playback"
                  compact
                  recording={
                    bodyCamRecordings.find((r) => r.id === selectedPosClipId) ?? bodyCamRecordings[0]
                  }
                />
              </div>
            )}

            <section className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <h2 className="font-headline text-[16px] font-bold text-on-surface">
                  Recent BodyCam Evidence ({bodyCamRecordings.length})
                </h2>
                <span className="font-label text-[12px] font-semibold text-secondary-accessible">
                  Auto-Owner Dispatch
                </span>
              </div>

              <div className="bg-surface rounded-md border border-outline-variant divide-y divide-outline-variant">
                {bodyCamRecordings.slice(0, 5).map((rec) => (
                  <div key={rec.id} className="p-3 flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="font-mono text-[13px] font-semibold text-on-surface">
                          {rec.plateNo}
                        </span>
                        <span className="font-mono text-[11px] text-primary ml-2">{rec.id}</span>
                        <p className="font-body text-[12px] text-on-surface-variant">
                          {rec.offenceTitle} · {rec.wardenName}
                        </p>
                      </div>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full font-label text-[11px] font-semibold ${
                          rec.sentToOwner
                            ? 'bg-success-container text-on-success-container'
                            : 'bg-warning-container text-on-warning-container'
                        }`}
                      >
                        {rec.sentToOwner ? 'Sent to Owner' : 'Pending'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[12px]">
                      <span className="text-on-surface-variant truncate">
                        {rec.ownerName} ({rec.ownerPhone})
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setSelectedPosClipId(rec.id)}
                          className="min-h-[32px] px-2.5 py-1 rounded bg-surface-subtle text-primary font-label text-[11px] font-semibold"
                        >
                          Watch
                        </button>
                        <button
                          type="button"
                          onClick={() => sendBodyCamToOwner(rec.id)}
                          className="min-h-[32px] px-2.5 py-1 rounded bg-secondary-accessible text-on-secondary-accessible font-label text-[11px] font-semibold"
                        >
                          {rec.sentToOwner ? 'Resend' : 'Send to Owner'}
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}

        {/* VIOLATION TAB: Create Citation */}
        {posTab === 'violation' && (
          <>
            <div>
              <h1 className="font-headline text-[22px] leading-[28px] font-bold text-on-surface">
                Create Violation Ticket
              </h1>
              <p className="font-body text-[14px] text-on-surface-variant">
                Issue digital citation, attach dual BodyCam video &amp; send SMS
              </p>
            </div>

            <div className="bg-surface rounded-md border border-outline-variant p-4 flex flex-col gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-[13px] font-semibold text-on-surface">
                  Vehicle Registration Plate
                </span>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={scannedPlate}
                    onChange={(e) => {
                      const val = e.target.value.toUpperCase();
                      setScannedPlate(val);
                      setPlateDraft(val);
                    }}
                    placeholder="GR-4821-24"
                    className="flex-1 min-h-[48px] px-3 rounded bg-surface-canvas border border-outline-variant font-mono text-[15px] font-semibold uppercase focus:border-primary focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setPosTab('scan')}
                    className="min-h-[48px] px-3 rounded bg-surface-subtle text-primary font-label text-[13px] font-semibold inline-flex items-center gap-1"
                  >
                    <span className="material-symbols-outlined text-[18px]">qr_code_scanner</span>
                    <span>OCR</span>
                  </button>
                </div>
              </label>

              <div className="flex flex-col gap-2">
                <span className="font-label text-[13px] font-semibold text-on-surface">
                  Select Offence Tariff
                </span>
                <div className="flex flex-col gap-2">
                  {offences.map((off) => {
                    const selected = prefillOffenceCode === off.code;
                    return (
                      <button
                        key={off.id}
                        type="button"
                        onClick={() => setPrefillOffenceCode(off.code)}
                        className={`w-full p-3 rounded border text-left flex items-center justify-between gap-3 transition-colors ${
                          selected
                            ? 'bg-surface-subtle border-primary text-on-surface'
                            : 'bg-surface-canvas border-outline-variant text-on-surface hover:bg-surface'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="font-title text-[14px] font-semibold truncate">
                            {off.title}
                          </p>
                          <p className="font-body text-[12px] text-on-surface-variant">
                            {off.code} · {off.statute}
                          </p>
                        </div>
                        <span className="font-mono text-[14px] font-semibold text-primary tabular-nums shrink-0">
                          GHS {off.penaltyGhs}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-[13px] font-semibold text-on-surface">
                  Location &amp; Patrol Zone
                </span>
                <select
                  value={currentZone}
                  onChange={(e) => setCurrentZone(e.target.value)}
                  className="min-h-[46px] px-3 rounded bg-surface-canvas border border-outline-variant font-body text-[14px] focus:border-primary focus:outline-none"
                >
                  {OsuZones.map((z) => (
                    <option key={z} value={z}>
                      {z}
                    </option>
                  ))}
                </select>
              </label>

              {/* Dual Body Camera Evidence Card */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="font-label text-[13px] font-semibold text-on-surface">
                    Body Camera (Incident &amp; Warden)
                  </span>
                  <button
                    type="button"
                    onClick={() => setPosTab('bodycam')}
                    className="font-label text-[12px] font-semibold text-primary hover:underline"
                  >
                    Open Live Cam
                  </button>
                </div>
                <div className="rounded bg-surface-canvas border border-outline-variant p-3 flex flex-col gap-2.5">
                  <label className="inline-flex items-center gap-2 font-label text-[12px] font-semibold text-on-surface cursor-pointer">
                    <input
                      type="checkbox"
                      checked={attachBodyCamOnCite}
                      onChange={(e) => setAttachBodyCamOnCite(e.target.checked)}
                      className="rounded border-outline-variant text-primary"
                    />
                    <span>Attach sharp dual-lens video &amp; send to car owner</span>
                  </label>
                  {attachBodyCamOnCite && (
                    <div className="grid grid-cols-2 gap-2">
                      <div className="relative h-[78px] rounded overflow-hidden bg-on-surface">
                        <SafeImage
                          src={STITCH_IMAGES.bodyCamIncident}
                          alt="Bodycam incident view"
                          fallbackText="INCIDENT"
                          className="w-full h-full object-cover"
                        />
                        <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-on-surface/85 text-surface font-mono text-[9px]">
                          Incident HDR
                        </span>
                      </div>
                      <div className="relative h-[78px] rounded overflow-hidden bg-on-surface">
                        <SafeImage
                          src={STITCH_IMAGES.bodyCamWarden}
                          alt="Bodycam warden view"
                          fallbackText="WARDEN"
                          className="w-full h-full object-cover object-top"
                        />
                        <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-on-surface/85 text-surface font-mono text-[9px]">
                          Warden HDR
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="font-label text-[13px] font-semibold text-on-surface">
                  Consolidated Settlement Account
                </span>
                <div className="rounded bg-surface-canvas border border-outline-variant p-3 flex flex-col gap-0.5">
                  <span className="font-title text-[13px] font-semibold text-on-surface">
                    {CONSOLIDATED_BANK_ACCOUNT.accountName}
                  </span>
                  <span className="font-mono text-[12px] text-primary tabular-nums">
                    {CONSOLIDATED_BANK_ACCOUNT.bankName} · {CONSOLIDATED_BANK_ACCOUNT.accountNumber}
                  </span>
                  <span className="font-body text-[12px] text-secondary-accessible font-semibold">
                    Direct settlement · No third-party collections
                  </span>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="font-label text-[13px] font-semibold text-on-surface">
                  Owner SMS &amp; Video Alert (Auto-Dispatched)
                </span>
                <div className="rounded bg-surface-subtle border border-outline-variant p-3 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-title text-[13px] font-semibold text-on-surface">
                      {verifiedVehicle.ownerName}
                    </span>
                    <span className="font-mono text-[12px] font-semibold text-primary tabular-nums">
                      {ownerPhoneOverride.trim() || verifiedVehicle.ownerPhone}
                    </span>
                  </div>
                  <input
                    type="tel"
                    value={ownerPhoneOverride}
                    onChange={(e) => setOwnerPhoneOverride(e.target.value)}
                    placeholder={`DVLA Phone: ${verifiedVehicle.ownerPhone} (optional override)`}
                    className="min-h-[38px] px-2.5 rounded bg-surface border border-outline-variant font-mono text-[12px] focus:border-primary focus:outline-none"
                  />
                  <span className="font-body text-[12px] text-on-surface-variant">
                    Offence notice, Consolidated Bank payment ref &amp; dual BodyCam video link are sent to the car owner immediately.
                  </span>
                </div>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-[13px] font-semibold text-on-surface">
                  Field Notes (Optional)
                </span>
                <input
                  type="text"
                  value={violationNotes}
                  onChange={(e) => setViolationNotes(e.target.value)}
                  placeholder="e.g. Parked opposite fire hydrant"
                  className="min-h-[44px] px-3 rounded bg-surface-canvas border border-outline-variant font-body text-[14px] focus:border-primary focus:outline-none"
                />
              </label>

              <div className="flex flex-col gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => handleIssueCitation(true)}
                  className="w-full min-h-[48px] px-4 py-2 rounded bg-secondary-accessible text-on-secondary-accessible font-label text-[14px] font-semibold inline-flex items-center justify-center gap-2 hover:opacity-95"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    payments
                  </span>
                  <span>Issue &amp; Collect Fine Now</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleIssueCitation(false)}
                  className="w-full min-h-[48px] px-4 py-2 rounded bg-primary text-on-primary font-label text-[14px] font-semibold inline-flex items-center justify-center gap-2 hover:opacity-95"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    print
                  </span>
                  <span>Issue Unpaid Citation (Print &amp; SMS)</span>
                </button>
              </div>
            </div>
          </>
        )}

        {/* TICKETS TAB: Officer's Citations */}
        {posTab === 'tickets' && (
          <>
            <div className="flex items-center justify-between gap-2">
              <div>
                <h1 className="font-headline text-[22px] leading-[28px] font-bold text-on-surface">
                  Issued Tickets
                </h1>
                <p className="font-body text-[14px] text-on-surface-variant">
                  Tap any citation for thermal receipt or payment
                </p>
              </div>
              <div className="inline-flex rounded bg-surface border border-outline-variant p-1">
                {(['All', 'Paid', 'Unpaid'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setTicketTabFilter(f)}
                    className={`px-2.5 py-1 rounded font-label text-[12px] font-semibold ${
                      ticketTabFilter === f
                        ? 'bg-primary text-on-primary'
                        : 'text-on-surface-variant'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-surface rounded-md border border-outline-variant divide-y divide-outline-variant">
              {filteredOfficerTickets.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onSelectTicket(t)}
                  className="w-full p-3.5 flex items-center justify-between gap-3 text-left hover:bg-surface-canvas transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[14px] font-semibold text-on-surface">
                        {t.plateNo}
                      </span>
                      <span className="font-mono text-[11px] text-primary">{t.id}</span>
                      {t.offlineQueued && (
                        <span className="text-[11px] font-label font-semibold text-warning">
                          · Offline Queue
                        </span>
                      )}
                    </div>
                    <p className="font-body text-[13px] text-on-surface-variant truncate">
                      {t.offenceTitle} · GHS {t.penaltyGhs}
                    </p>
                  </div>
                  <span
                    className={`inline-flex items-center px-2.5 py-1 rounded-full font-label text-[12px] font-semibold shrink-0 ${
                      t.status === 'Paid'
                        ? 'bg-success-container text-on-success-container'
                        : t.status === 'Pending Payment'
                        ? 'bg-warning-container text-on-warning-container'
                        : 'bg-error-container text-on-error-container'
                    }`}
                  >
                    {t.status}
                  </span>
                </button>
              ))}
            </div>
          </>
        )}

        {/* SETTINGS TAB: Terminal, Biometric & Shift Configuration */}
        {posTab === 'settings' && (
          <>
            <div>
              <h1 className="font-headline text-[22px] leading-[28px] font-bold text-on-surface">
                POS Terminal Settings
              </h1>
              <p className="font-body text-[14px] text-on-surface-variant">
                Device {officer.deviceId} · Sunmi V2s Plus
              </p>
            </div>

            {/* Officer Biometric & Fingerprint Management Card */}
            <div className="bg-surface rounded-md border border-outline-variant p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-headline text-[16px] font-bold text-on-surface">
                    Fingerprint Management
                  </h2>
                  <p className="font-body text-[12px] text-on-surface-variant">
                    {officer.name} · {officer.fingerprintTemplateId ?? 'No Template'}
                  </p>
                </div>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-label text-[11px] font-semibold ${
                    officer.fingerprintStatus === 'Verified'
                      ? 'bg-success-container text-on-success-container'
                      : officer.fingerprintStatus === 'Pending Enrollment'
                      ? 'bg-warning-container text-on-warning-container'
                      : 'bg-error-container text-on-error-container'
                  }`}
                >
                  <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                    fingerprint
                  </span>
                  <span>{officer.fingerprintStatus}</span>
                </span>
              </div>

              {officer.enrolledFingers.length > 0 ? (
                <div className="flex flex-col gap-2">
                  {officer.enrolledFingers.map((f) => (
                    <div
                      key={f.id}
                      className="bg-surface-canvas rounded border border-outline-variant px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <div>
                        <p className="font-title text-[13px] font-semibold text-on-surface">
                          {f.label}
                        </p>
                        <p className="font-mono text-[11px] text-on-surface-variant">
                          Quality {f.qualityPct}% · {f.enrolledAt}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeWardenFinger(officer.id, f.id)}
                        className="text-[11px] font-label font-semibold text-error hover:underline"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="font-body text-[12px] text-on-surface-variant bg-surface-canvas rounded border border-outline-variant p-2.5">
                  No enrolled fingerprints for {officer.name}. Enroll a finger below for biometric sign-in.
                </p>
              )}

              {settingsEnrollOpen ? (
                <div className="flex flex-col gap-2">
                  <BiometricScannerPad
                    mode="enroll"
                    compact
                    selectedFinger={settingsFingerLabel}
                    onSelectFinger={setSettingsFingerLabel}
                    onComplete={(qualityPct) => {
                      enrollWardenFinger(officer.id, settingsFingerLabel, qualityPct);
                      setSettingsEnrollOpen(false);
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setSettingsEnrollOpen(false)}
                    className="font-label text-[12px] font-semibold text-on-surface-variant hover:text-on-surface self-end"
                  >
                    Cancel Enrollment
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setSettingsEnrollOpen(true)}
                  className="w-full min-h-[42px] px-3 rounded bg-surface-subtle text-primary font-label text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-primary-container"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    fingerprint
                  </span>
                  <span>Enroll Additional Finger</span>
                </button>
              )}

              <div className="grid grid-cols-2 gap-2 pt-1 border-t border-outline-variant">
                <button
                  type="button"
                  onClick={() => {
                    setAuthBadgeId(officer.id);
                    signOutOfficer();
                  }}
                  className="min-h-[42px] px-3 rounded bg-surface border border-outline-variant text-on-surface font-label text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-surface-canvas"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    logout
                  </span>
                  <span>Officer Sign-In</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPosAuthScreen('register')}
                  className="min-h-[42px] px-3 rounded bg-surface border border-outline-variant text-primary font-label text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-surface-subtle"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    person_add
                  </span>
                  <span>Register Warden</span>
                </button>
              </div>
            </div>

            <div className="bg-surface rounded-md border border-outline-variant p-4 flex flex-col gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-[13px] font-semibold text-on-surface">
                  Assigned Patrol Zone
                </span>
                <select
                  value={currentZone}
                  onChange={(e) => {
                    setCurrentZone(e.target.value);
                    showToast(`Patrol zone switched to ${e.target.value}`, 'info');
                  }}
                  className="min-h-[46px] px-3 rounded bg-surface-canvas border border-outline-variant font-body text-[14px] focus:border-primary focus:outline-none"
                >
                  {OsuZones.map((z) => (
                    <option key={z} value={z}>
                      {z}
                    </option>
                  ))}
                </select>
              </label>

              <div className="flex items-center justify-between py-2 border-t border-outline-variant">
                <div>
                  <p className="font-title text-[14px] font-semibold text-on-surface">
                    Network Connectivity
                  </p>
                  <p className="font-body text-[12px] text-on-surface-variant">
                    {posOnline
                      ? 'Connected to National Admin ledger'
                      : `${offlineQueueCount} ticket(s) waiting in local queue`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={togglePosOnline}
                  className="min-h-[38px] px-3 rounded bg-surface-subtle text-primary font-label text-[13px] font-semibold"
                >
                  {posOnline ? 'Go Offline' : 'Reconnect'}
                </button>
              </div>

              <div className="flex items-center justify-between py-2 border-t border-outline-variant">
                <div>
                  <p className="font-title text-[14px] font-semibold text-on-surface">
                    Bluetooth Thermal Printer
                  </p>
                  <p className="font-body text-[12px] text-secondary-accessible font-semibold">
                    Paired · 58mm Roll Ready
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    showToast('Test receipt printed on Sunmi 58mm Thermal Printer', 'success')
                  }
                  className="min-h-[38px] px-3 rounded bg-surface text-on-surface border border-outline-variant font-label text-[13px] font-semibold hover:bg-surface-canvas"
                >
                  Test Print
                </button>
              </div>

              {!embeddedInSplit && (
                <button
                  type="button"
                  onClick={() => setWorkspaceMode('admin')}
                  className="w-full min-h-[46px] px-4 rounded bg-primary text-on-primary font-label text-[14px] font-semibold inline-flex items-center justify-center gap-2 mt-2"
                >
                  <span className="material-symbols-outlined text-[18px]">dashboard</span>
                  <span>Switch to Web Admin Console</span>
                </button>
              )}
            </div>
          </>
        )}
      </main>

      {/* 6-Tab Bottom Navigation Bar */}
      <nav
        aria-label="Mobile POS Navigation"
        className="z-30 bg-surface border-t border-outline-variant px-0.5 py-2 shrink-0"
      >
        <ul className="grid grid-cols-6 items-center">
          {navItems.map((tab) => {
            const active = posTab === tab.id;
            return (
              <li key={tab.id}>
                <button
                  type="button"
                  onClick={() => setPosTab(tab.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`w-full min-h-[44px] flex flex-col items-center justify-center gap-0.5 py-1 transition-colors ${
                    active ? 'text-primary' : 'text-on-surface-variant hover:text-primary'
                  }`}
                >
                  <span
                    className={`material-symbols-outlined text-[19px] ${active ? 'filled' : ''}`}
                    aria-hidden="true"
                  >
                    {tab.icon}
                  </span>
                  <span className="font-label text-[11px] leading-[14px] font-semibold whitespace-nowrap">
                    {tab.label}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Gate Entry/Exit Capture Modal */}
      {gateModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-on-surface/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleGateSubmit}
            className="bg-surface rounded-md border border-outline-variant w-full max-w-[390px] p-5 flex flex-col gap-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-headline text-[18px] font-bold text-on-surface">
                Record Gate Passage
              </h3>
              <button
                type="button"
                onClick={() => setGateModalOpen(false)}
                className="w-8 h-8 rounded flex items-center justify-center text-on-surface-variant hover:bg-surface-canvas"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <label className="flex flex-col gap-1">
              <span className="font-label text-[12px] font-semibold text-on-surface-variant">
                Plate Number
              </span>
              <input
                type="text"
                required
                value={gatePlate}
                onChange={(e) => setGatePlate(e.target.value.toUpperCase())}
                className="min-h-[44px] px-3 rounded bg-surface-canvas border border-outline-variant font-mono text-[14px] uppercase"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-semibold text-on-surface-variant">
                  Direction
                </span>
                <select
                  value={gateDirection}
                  onChange={(e) => setGateDirection(e.target.value as 'Entry' | 'Exit')}
                  className="min-h-[44px] px-3 rounded bg-surface-canvas border border-outline-variant font-body text-[14px]"
                >
                  <option value="Entry">Entry</option>
                  <option value="Exit">Exit</option>
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-semibold text-on-surface-variant">
                  Lot Fee (GHS)
                </span>
                <input
                  type="number"
                  min="0"
                  value={gateFee}
                  onChange={(e) => setGateFee(e.target.value)}
                  className="min-h-[44px] px-3 rounded bg-surface-canvas border border-outline-variant font-mono text-[14px]"
                />
              </label>
            </div>

            <button
              type="submit"
              className="w-full min-h-[46px] rounded bg-primary text-on-primary font-label text-[14px] font-semibold"
            >
              Confirm &amp; Log Gate Event
            </button>
          </form>
        </div>
      )}

      {/* Emergency Dispatch Confirmation Modal */}
      {sosConfirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-surface rounded-md border border-outline-variant w-full max-w-[380px] p-5 flex flex-col gap-4 shadow-xl">
            <div className="flex items-center gap-3 text-error">
              <span className="material-symbols-outlined text-[28px]" aria-hidden="true">
                sos
              </span>
              <h3 className="font-headline text-[18px] font-bold">
                Confirm Emergency Dispatch
              </h3>
            </div>
            <p className="font-body text-[14px] text-on-surface-variant">
              This transmits an immediate priority beacon with your live GPS coordinates
              (5.5600°N, 0.2057°W) to Accra Metro Command &amp; Police Support.
            </p>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setSosConfirmOpen(false)}
                className="flex-1 min-h-[44px] rounded border border-outline-variant font-label text-[14px] font-semibold text-on-surface"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerEmergencyDispatch();
                  setSosConfirmOpen(false);
                }}
                className="flex-1 min-h-[44px] rounded bg-error text-on-error font-label text-[14px] font-semibold"
              >
                Send SOS Alert
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
