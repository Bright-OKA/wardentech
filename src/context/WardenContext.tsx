import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  Ticket,
  Warden,
  OffenceType,
  DeviceTerminal,
  Assembly,
  AuditLogEntry,
  VehicleRecord,
  GateLogEntry,
  PaymentChannel,
  SmsAlert,
  EnrolledFinger,
  FingerLabel,
  BodyCamRecording,
  INITIAL_TICKETS,
  INITIAL_WARDENS,
  INITIAL_OFFENCES,
  INITIAL_DEVICES,
  INITIAL_ASSEMBLIES,
  INITIAL_AUDIT_LOGS,
  INITIAL_VEHICLES,
  INITIAL_SMS_ALERTS,
  INITIAL_BODYCAM_RECORDINGS,
  STITCH_IMAGES,
  formatOwnerSmsMessage,
} from '../data/wardenData';

export type WorkspaceMode = 'admin' | 'pos' | 'split';
export type AdminNavTab =
  | 'dashboard'
  | 'tickets'
  | 'payments'
  | 'sms'
  | 'bodycam'
  | 'wardens'
  | 'register'
  | 'fingerprints'
  | 'offences'
  | 'devices'
  | 'assemblies'
  | 'audit';
export type PosNavTab = 'home' | 'scan' | 'bodycam' | 'violation' | 'tickets' | 'settings';
export type PosAuthScreen = 'none' | 'signin' | 'register';

interface WardenContextValue {
  // Workspace shell navigation
  workspaceMode: WorkspaceMode;
  setWorkspaceMode: (mode: WorkspaceMode) => void;
  adminTab: AdminNavTab;
  setAdminTab: (tab: AdminNavTab) => void;
  posTab: PosNavTab;
  setPosTab: (tab: PosNavTab) => void;

  // Global shared state
  tickets: Ticket[];
  wardens: Warden[];
  offences: OffenceType[];
  devices: DeviceTerminal[];
  assemblies: Assembly[];
  auditLogs: AuditLogEntry[];
  smsAlerts: SmsAlert[];
  gateLogs: GateLogEntry[];
  vehicles: Record<string, VehicleRecord>;

  // Mobile POS Patrol & Connectivity state
  patrolActive: boolean;
  togglePatrol: () => void;
  patrolSeconds: number;
  currentZone: string;
  setCurrentZone: (zone: string) => void;
  posOnline: boolean;
  togglePosOnline: () => void;
  offlineQueueCount: number;
  syncOfflineQueue: () => number;

  // OCR & Violation prefill state
  scannedPlate: string;
  setScannedPlate: (plate: string) => void;
  prefillOffenceCode: string;
  setPrefillOffenceCode: (code: string) => void;
  lookupVehicle: (plate: string) => VehicleRecord;
  openCreateViolationForPlate: (plate: string, offenceCode?: string) => void;

  // Officer Sign-in & POS Auth flow
  signedInOfficerId: string;
  posAuthScreen: PosAuthScreen;
  setPosAuthScreen: (screen: PosAuthScreen) => void;
  signInOfficer: (
    officerId: string,
    method: 'pin' | 'fingerprint',
    pinInput?: string
  ) => { ok: boolean; error?: string };
  signOutOfficer: () => void;

  // Warden Registration & Fingerprint Management
  registerWarden: (input: {
    name: string;
    badgeId?: string;
    assemblyId: string;
    zone: string;
    shift: string;
    phone: string;
    pinCode: string;
    initialFinger?: { label: FingerLabel; qualityPct: number } | null;
  }) => Warden;
  enrollWardenFinger: (wardenId: string, label: FingerLabel, qualityPct: number) => void;
  removeWardenFinger: (wardenId: string, fingerId: string) => void;
  toggleFingerprintAccess: (wardenId: string) => void;

  // Body Camera Dual-Lens state & actions
  bodyCamRecordings: BodyCamRecording[];
  bodyCamActive: boolean;
  toggleBodyCam: () => void;
  liveRecordingActive: boolean;
  setLiveRecordingActive: (active: boolean) => void;
  liveRecordSeconds: number;
  resetLiveRecordSeconds: () => void;
  hdrSharpnessLock: boolean;
  setHdrSharpnessLock: (enabled: boolean) => void;
  lowLightBoost: boolean;
  setLowLightBoost: (enabled: boolean) => void;
  saveBodyCamRecording: (input: {
    plateNo: string;
    offenceTitle?: string;
    zone?: string;
    ticketId?: string | null;
    durationSec: number;
    videoUrl?: string;
    ownerPhoneOverride?: string;
    autoSendToOwner?: boolean;
  }) => BodyCamRecording;
  sendBodyCamToOwner: (recordingId: string, phoneOverride?: string) => void;

  // Mutations synced across Mobile POS & Web Admin
  issueTicket: (input: {
    plateNo: string;
    offenceCode: string;
    zone: string;
    collectNow: boolean;
    paymentChannel?: PaymentChannel;
    notes?: string;
    ownerPhoneOverride?: string;
    attachBodyCam?: boolean;
    bodyCamId?: string | null;
    source: 'Mobile POS' | 'Web Admin';
  }) => Ticket;
  settleTicket: (ticketId: string, channel: PaymentChannel) => void;
  resendSmsAlert: (ticketId: string, phoneOverride?: string) => void;
  recordGateEvent: (plateNo: string, gateName: string, direction: 'Entry' | 'Exit', feeGhs: number) => GateLogEntry;
  triggerEmergencyDispatch: () => void;
  addAuditLog: (entry: Omit<AuditLogEntry, 'id' | 'timestamp'>) => void;
  toggleWardenStatus: (wardenId: string) => void;
  addOffenceType: (offence: Omit<OffenceType, 'id'>) => void;
  resetDemoData: () => void;

  // Toast feedback
  toastMessage: { text: string; tone: 'success' | 'warning' | 'error' | 'info' } | null;
  showToast: (text: string, tone?: 'success' | 'warning' | 'error' | 'info') => void;
}

const STORAGE_KEY = 'warden_tech_state_v1';

const WardenContext = createContext<WardenContextValue | null>(null);

function nowTimeStr() {
  const d = new Date();
  return d.toTimeString().slice(0, 8);
}

function nowDateTimeStr() {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
}

export function WardenProvider({ children }: { children: React.ReactNode }) {
  const loadSaved = () => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch {
      // ignore storage errors
    }
    return null;
  };

  const saved = loadSaved();

  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>('admin');
  const [adminTab, setAdminTab] = useState<AdminNavTab>('dashboard');
  const [posTab, setPosTab] = useState<PosNavTab>('home');

  const [tickets, setTickets] = useState<Ticket[]>(() => {
    const persisted: Ticket[] = Array.isArray(saved?.tickets) ? saved.tickets : INITIAL_TICKETS;
    return persisted.map((t) =>
      t.status === 'Paid' ? { ...t, paymentChannel: 'Main Consolidated Bank Account' } : t
    );
  });
  const [wardens, setWardens] = useState<Warden[]>(() => {
    const persisted: Warden[] = Array.isArray(saved?.wardens) ? saved.wardens : INITIAL_WARDENS;
    return persisted.map((w) => {
      const def = INITIAL_WARDENS.find((d) => d.id === w.id);
      return {
        ...w,
        phone: w.phone ?? def?.phone ?? '+233 24 000 0000',
        pinCode: w.pinCode ?? def?.pinCode ?? '1234',
        fingerprintEnrolled: w.fingerprintEnrolled ?? def?.fingerprintEnrolled ?? false,
        fingerprintStatus: w.fingerprintStatus ?? def?.fingerprintStatus ?? 'Pending Enrollment',
        fingerprintTemplateId: w.fingerprintTemplateId ?? def?.fingerprintTemplateId ?? null,
        enrolledFingers: Array.isArray(w.enrolledFingers)
          ? w.enrolledFingers
          : def?.enrolledFingers ?? [],
      };
    });
  });
  const [signedInOfficerId, setSignedInOfficerId] = useState<string>(
    saved?.signedInOfficerId ?? 'WT-4092'
  );
  const [posAuthScreen, setPosAuthScreen] = useState<PosAuthScreen>('none');
  const [offences, setOffences] = useState<OffenceType[]>(() => {
    const persisted: OffenceType[] = Array.isArray(saved?.offences) ? saved.offences : [];
    if (persisted.length === 0) return INITIAL_OFFENCES;
    const existingCodes = new Set(persisted.map((o) => o.code));
    const missingDefaults = INITIAL_OFFENCES.filter((o) => !existingCodes.has(o.code));
    return [...persisted, ...missingDefaults];
  });
  const [devices, setDevices] = useState<DeviceTerminal[]>(saved?.devices ?? INITIAL_DEVICES);
  const [assemblies] = useState<Assembly[]>(INITIAL_ASSEMBLIES);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(saved?.auditLogs ?? INITIAL_AUDIT_LOGS);
  const [smsAlerts, setSmsAlerts] = useState<SmsAlert[]>(saved?.smsAlerts ?? INITIAL_SMS_ALERTS);
  const [bodyCamRecordings, setBodyCamRecordings] = useState<BodyCamRecording[]>(
    Array.isArray(saved?.bodyCamRecordings) ? saved.bodyCamRecordings : INITIAL_BODYCAM_RECORDINGS
  );
  const [bodyCamActive, setBodyCamActive] = useState<boolean>(true);
  const [liveRecordingActive, setLiveRecordingActive] = useState<boolean>(true);
  const [liveRecordSeconds, setLiveRecordSeconds] = useState<number>(18);
  const [hdrSharpnessLock, setHdrSharpnessLock] = useState<boolean>(true);
  const [lowLightBoost, setLowLightBoost] = useState<boolean>(false);
  const [gateLogs, setGateLogs] = useState<GateLogEntry[]>(
    saved?.gateLogs ?? [
      {
        id: 'gate-1',
        plateNo: 'GE-3319-24',
        gateName: 'Osu Oxford Lot A',
        direction: 'Entry',
        timestamp: '09:14:22',
        feeGhs: 10,
      },
    ]
  );

  const [patrolActive, setPatrolActive] = useState<boolean>(true);
  const [patrolSeconds, setPatrolSeconds] = useState<number>(2 * 3600 + 14 * 60 + 38);
  const [currentZone, setCurrentZone] = useState<string>('Zone 2 — Osu Oxford St');
  const [posOnline, setPosOnline] = useState<boolean>(true);

  const [scannedPlate, setScannedPlate] = useState<string>('GR-4821-24');
  const [prefillOffenceCode, setPrefillOffenceCode] = useState<string>('WT-101');
  const [toastMessage, setToastMessage] = useState<{
    text: string;
    tone: 'success' | 'warning' | 'error' | 'info';
  } | null>(null);

  const showToast = useCallback(
    (text: string, tone: 'success' | 'warning' | 'error' | 'info' = 'info') => {
      setToastMessage({ text, tone });
    },
    []
  );

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(null), 3500);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  // Patrol timer matching Stitch script (ticks 1s while active)
  useEffect(() => {
    const interval = setInterval(() => {
      if (patrolActive) {
        setPatrolSeconds((s) => s + 1);
      }
      if (bodyCamActive && liveRecordingActive) {
        setLiveRecordSeconds((s) => s + 1);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [patrolActive, bodyCamActive, liveRecordingActive]);

  const resetLiveRecordSeconds = useCallback(() => {
    setLiveRecordSeconds(0);
  }, []);

  // Persist mutable state to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          tickets,
          wardens,
          offences,
          devices,
          auditLogs,
          smsAlerts,
          bodyCamRecordings: bodyCamRecordings.map((r) => ({ ...r, videoUrl: undefined })),
          gateLogs,
          signedInOfficerId,
        })
      );
    } catch {
      // ignore storage quota errors
    }
  }, [
    tickets,
    wardens,
    offences,
    devices,
    auditLogs,
    smsAlerts,
    bodyCamRecordings,
    gateLogs,
    signedInOfficerId,
  ]);

  const offlineQueueCount = tickets.filter((t) => t.offlineQueued).length;

  const addAuditLog = useCallback(
    (entry: Omit<AuditLogEntry, 'id' | 'timestamp'>) => {
      const full: AuditLogEntry = {
        ...entry,
        id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        timestamp: nowTimeStr(),
      };
      setAuditLogs((prev) => [full, ...prev]);
    },
    []
  );

  const togglePatrol = useCallback(() => {
    const activeWarden = wardens.find((w) => w.id === signedInOfficerId) ?? wardens[0];
    setPatrolActive((prev) => {
      const next = !prev;
      setWardens((ws) =>
        ws.map((w) =>
          w.id === activeWarden.id ? { ...w, status: next ? 'Active Patrol' : 'Paused' } : w
        )
      );
      addAuditLog({
        actor: activeWarden.name,
        role: 'Field Warden',
        action: next ? 'Patrol Resumed' : 'Patrol Paused',
        targetRef: activeWarden.id,
        details: `${currentZone} session ${next ? 'resumed' : 'paused'}`,
        assemblyName: activeWarden.assemblyName,
        category: 'Patrol',
      });
      showToast(next ? 'Patrol session active' : 'Patrol session paused', next ? 'success' : 'warning');
      return next;
    });
  }, [addAuditLog, currentZone, showToast, signedInOfficerId, wardens]);

  const syncOfflineQueue = useCallback(() => {
    const activeWarden = wardens.find((w) => w.id === signedInOfficerId) ?? wardens[0];
    let synced = 0;
    setTickets((prev) =>
      prev.map((t) => {
        if (t.offlineQueued) {
          synced += 1;
          return { ...t, offlineQueued: false, smsSent: true };
        }
        return t;
      })
    );
    setSmsAlerts((prev) =>
      prev.map((sms) =>
        sms.status === 'Queued (Offline)'
          ? { ...sms, status: 'Delivered', sentAt: nowDateTimeStr() }
          : sms
      )
    );
    setDevices((ds) =>
      ds.map((d) =>
        d.id === activeWarden.deviceId
          ? { ...d, online: true, pendingSyncCount: 0, lastSync: 'Just now' }
          : d
      )
    );
    if (synced > 0) {
      addAuditLog({
        actor: `POS Terminal ${activeWarden.deviceId}`,
        role: 'Sync Engine',
        action: 'Offline Queue & Owner SMS Synced',
        targetRef: `${synced} Citation(s)`,
        details: `Synced ${synced} offline ticket(s) and dispatched queued owner SMS alerts`,
        assemblyName: activeWarden.assemblyName,
        category: 'System',
      });
      showToast(`Synced ${synced} offline ticket(s) & dispatched owner SMS alerts`, 'success');
    }
    return synced;
  }, [addAuditLog, showToast, signedInOfficerId, wardens]);

  const togglePosOnline = useCallback(() => {
    const activeWarden = wardens.find((w) => w.id === signedInOfficerId) ?? wardens[0];
    setPosOnline((prev) => {
      const next = !prev;
      setDevices((ds) =>
        ds.map((d) => (d.id === activeWarden.deviceId ? { ...d, online: next } : d))
      );
      if (next) {
        // Auto-sync offline queue when coming back online
        setTimeout(() => {
          syncOfflineQueue();
        }, 250);
        showToast('POS Terminal online · Syncing queue', 'success');
      } else {
        showToast('Offline Mode enabled · Tickets will queue locally', 'warning');
      }
      return next;
    });
  }, [showToast, signedInOfficerId, syncOfflineQueue, wardens]);

  const lookupVehicle = useCallback((plate: string): VehicleRecord => {
    const clean = plate.trim().toUpperCase();
    if (INITIAL_VEHICLES[clean]) {
      return INITIAL_VEHICLES[clean];
    }
    return {
      plateNo: clean || 'GR-0000-24',
      makeModel: 'Nissan Almera',
      colorClass: 'Metallic Grey · Private',
      roadworthy: 'Valid (Oct 2026)',
      roadworthyValid: true,
      insurance: 'Active Policy',
      insuranceActive: true,
      matchConfidence: 92,
      ownerName: 'Registered Vehicle Owner',
      ownerPhone: '+233 24 550 1840',
    };
  }, []);

  const openCreateViolationForPlate = useCallback(
    (plate: string, offenceCode?: string) => {
      setScannedPlate(plate.trim().toUpperCase());
      if (offenceCode) setPrefillOffenceCode(offenceCode);
      setPosTab('violation');
    },
    []
  );

  const toggleBodyCam = useCallback(() => {
    const activeWarden = wardens.find((w) => w.id === signedInOfficerId) ?? wardens[0];
    setBodyCamActive((prev) => {
      const next = !prev;
      addAuditLog({
        actor: activeWarden.name,
        role: 'Field Warden',
        action: next ? 'Body Camera Armed (1080p60 HDR)' : 'Body Camera Standby',
        targetRef: activeWarden.id,
        details: `Dual-lens Incident + Warden camera ${
          next ? 'armed with HDR Sharpness Lock' : 'placed on standby'
        }`,
        assemblyName: activeWarden.assemblyName,
        category: 'Body Camera',
      });
      showToast(
        next ? 'Body Camera armed · Dual Incident + Warden HDR active' : 'Body Camera placed on standby',
        next ? 'success' : 'info'
      );
      return next;
    });
  }, [addAuditLog, showToast, signedInOfficerId, wardens]);

  const sendBodyCamToOwner = useCallback(
    (recordingId: string, phoneOverride?: string) => {
      const rec = bodyCamRecordings.find((r) => r.id === recordingId);
      if (!rec) return;
      const recipientPhone = phoneOverride?.trim() || rec.ownerPhone;
      const nowDT = nowDateTimeStr();

      setBodyCamRecordings((prev) =>
        prev.map((r) =>
          r.id === recordingId
            ? { ...r, sentToOwner: true, sentAt: nowDT, ownerPhone: recipientPhone }
            : r
        )
      );

      if (rec.ticketId) {
        setTickets((prev) =>
          prev.map((t) =>
            t.id === rec.ticketId
              ? { ...t, bodyCamId: rec.id, bodyCamSentToOwner: true, smsSent: true }
              : t
          )
        );
      }

      const smsRecord: SmsAlert = {
        id: `sms-cam-${Date.now()}`,
        ticketId: rec.ticketId ?? rec.id,
        plateNo: rec.plateNo,
        ownerName: rec.ownerName,
        recipientPhone,
        message: `WARDEN TECH VIDEO EVIDENCE: Sharp dual-lens Body Camera recording (${rec.id}, ${rec.resolution}) of incident "${rec.offenceTitle}" involving ${rec.plateNo} and ${rec.wardenName} at ${rec.zone} sent to registered owner. Watch clip: ${rec.evidenceUrl}`,
        status: posOnline ? 'Delivered' : 'Queued (Offline)',
        sentAt: nowDT,
        offenceTitle: rec.offenceTitle,
        penaltyGhs: tickets.find((t) => t.id === rec.ticketId)?.penaltyGhs ?? 150,
        bodyCamId: rec.id,
        evidenceUrl: rec.evidenceUrl,
      };
      setSmsAlerts((prev) => [smsRecord, ...prev]);

      addAuditLog({
        actor: rec.wardenName,
        role: 'Body Camera Evidence',
        action: 'Recorded Incident Sent to Owner',
        targetRef: rec.id,
        details: `Dual Incident + Warden HD clip (${rec.plateNo}) sent to ${rec.ownerName} (${recipientPhone})`,
        assemblyName: rec.assemblyName,
        category: 'Body Camera',
      });

      showToast(`Recorded incident (${rec.id}) sent to ${rec.ownerName} (${recipientPhone})`, 'success');
    },
    [addAuditLog, bodyCamRecordings, posOnline, showToast, tickets]
  );

  const saveBodyCamRecording = useCallback(
    (input: {
      plateNo: string;
      offenceTitle?: string;
      zone?: string;
      ticketId?: string | null;
      durationSec: number;
      videoUrl?: string;
      ownerPhoneOverride?: string;
      autoSendToOwner?: boolean;
    }): BodyCamRecording => {
      const plate = input.plateNo.trim().toUpperCase() || 'GR-4821-24';
      const vehicle = lookupVehicle(plate);
      const activeWarden = wardens.find((w) => w.id === signedInOfficerId) ?? wardens[0];
      const activeAssembly = assemblies.find((a) => a.id === activeWarden.assemblyId);
      const nowDT = nowDateTimeStr();
      const recId = `BCAM-2026-${9042 + bodyCamRecordings.length}`;
      const evidenceUrl = `https://evidence.wardentech.gh/clip/${recId}`;
      const ownerPhone = input.ownerPhoneOverride?.trim() || vehicle.ownerPhone;
      const shouldSend = Boolean(input.autoSendToOwner);

      const newRec: BodyCamRecording = {
        id: recId,
        ticketId: input.ticketId ?? null,
        plateNo: plate,
        offenceTitle: input.offenceTitle ?? 'Parking Enforcement Incident',
        wardenId: activeWarden.id,
        wardenName: activeWarden.name,
        assemblyName: activeAssembly?.shortName ?? activeWarden.assemblyName,
        zone: input.zone || currentZone,
        gpsCoords: activeWarden.gpsCoords || '5.5600°N, 0.2057°W',
        recordedAt: nowDT,
        durationSec: Math.max(5, input.durationSec),
        resolution: '1080p60 HDR',
        clarityScore: 99,
        hdrSharpness: true,
        lowLightEnhanced: lowLightBoost,
        incidentImage: STITCH_IMAGES.bodyCamIncident,
        wardenImage: STITCH_IMAGES.bodyCamWarden,
        videoUrl: input.videoUrl,
        ownerName: vehicle.ownerName,
        ownerPhone,
        sentToOwner: shouldSend,
        sentAt: shouldSend ? nowDT : null,
        evidenceUrl,
      };

      setBodyCamRecordings((prev) => [newRec, ...prev]);

      if (input.ticketId) {
        setTickets((prev) =>
          prev.map((t) =>
            t.id === input.ticketId
              ? { ...t, bodyCamId: recId, bodyCamSentToOwner: shouldSend }
              : t
          )
        );
      }

      addAuditLog({
        actor: activeWarden.name,
        role: 'Dual Body Camera',
        action: shouldSend ? 'Incident Recorded & Sent to Owner' : 'Dual BodyCam Clip Saved',
        targetRef: recId,
        details: `Captured sharp 1080p60 HDR Incident + Warden video (${newRec.durationSec}s) for ${plate}${
          shouldSend ? ` · Sent to ${vehicle.ownerName} (${ownerPhone})` : ''
        }`,
        assemblyName: newRec.assemblyName,
        category: 'Body Camera',
      });

      if (shouldSend) {
        const smsRecord: SmsAlert = {
          id: `sms-cam-${Date.now()}`,
          ticketId: input.ticketId ?? recId,
          plateNo: plate,
          ownerName: vehicle.ownerName,
          recipientPhone: ownerPhone,
          message: `WARDEN TECH VIDEO EVIDENCE: Sharp dual-lens Body Camera recording (${recId}, 1080p60 HDR) showing incident for ${plate} and officer ${activeWarden.name} at ${newRec.zone}. View clip: ${evidenceUrl}`,
          status: posOnline ? 'Delivered' : 'Queued (Offline)',
          sentAt: nowDT,
          offenceTitle: newRec.offenceTitle,
          penaltyGhs: 150,
          bodyCamId: recId,
          evidenceUrl,
        };
        setSmsAlerts((prev) => [smsRecord, ...prev]);
        showToast(`Dual BodyCam (${recId}) recorded & sent to ${vehicle.ownerName}`, 'success');
      } else {
        showToast(`Saved sharp dual BodyCam clip ${recId} (${newRec.durationSec}s)`, 'success');
      }

      return newRec;
    },
    [
      addAuditLog,
      assemblies,
      bodyCamRecordings.length,
      currentZone,
      lookupVehicle,
      lowLightBoost,
      posOnline,
      showToast,
      signedInOfficerId,
      wardens,
    ]
  );

  const issueTicket = useCallback(
    (input: {
      plateNo: string;
      offenceCode: string;
      zone: string;
      collectNow: boolean;
      paymentChannel?: PaymentChannel;
      notes?: string;
      ownerPhoneOverride?: string;
      attachBodyCam?: boolean;
      bodyCamId?: string | null;
      source: 'Mobile POS' | 'Web Admin';
    }): Ticket => {
      const off = offences.find((o) => o.code === input.offenceCode) ?? offences[0];
      const plate = input.plateNo.trim().toUpperCase() || 'GR-4821-24';
      const vehicle = lookupVehicle(plate);
      const recipientPhone = input.ownerPhoneOverride?.trim() || vehicle.ownerPhone;
      const nextNum = 8413 + tickets.length;
      const ticketId = `WT-2026-0${nextNum}`;
      const isOffline = input.source === 'Mobile POS' && !posOnline;
      const nowDT = nowDateTimeStr();

      const activeWarden = wardens.find((w) => w.id === signedInOfficerId) ?? wardens[0];
      const activeAssembly = assemblies.find((a) => a.id === activeWarden.assemblyId);

      const shouldAttachCam = input.attachBodyCam ?? bodyCamActive;
      let linkedBodyCamId: string | null = input.bodyCamId ?? null;
      let linkedEvidenceUrl: string | undefined;

      if (shouldAttachCam) {
        if (linkedBodyCamId) {
          const existing = bodyCamRecordings.find((r) => r.id === linkedBodyCamId);
          linkedEvidenceUrl = existing?.evidenceUrl;
          setBodyCamRecordings((prev) =>
            prev.map((r) =>
              r.id === linkedBodyCamId
                ? {
                    ...r,
                    ticketId,
                    plateNo: plate,
                    offenceTitle: off.title,
                    sentToOwner: !isOffline,
                    sentAt: !isOffline ? nowDT : null,
                    ownerPhone: recipientPhone,
                  }
                : r
            )
          );
        } else {
          const newCamId = `BCAM-2026-${9042 + bodyCamRecordings.length}`;
          linkedBodyCamId = newCamId;
          linkedEvidenceUrl = `https://evidence.wardentech.gh/clip/${newCamId}`;
          const newCam: BodyCamRecording = {
            id: newCamId,
            ticketId,
            plateNo: plate,
            offenceTitle: off.title,
            wardenId: activeWarden.id,
            wardenName: activeWarden.name,
            assemblyName: activeAssembly?.shortName ?? activeWarden.assemblyName,
            zone: input.zone || currentZone,
            gpsCoords: '5.5600°N, 0.2057°W',
            recordedAt: nowDT,
            durationSec: 28,
            resolution: '1080p60 HDR',
            clarityScore: 99,
            hdrSharpness: true,
            lowLightEnhanced: lowLightBoost,
            incidentImage: STITCH_IMAGES.bodyCamIncident,
            wardenImage: STITCH_IMAGES.bodyCamWarden,
            ownerName: vehicle.ownerName,
            ownerPhone: recipientPhone,
            sentToOwner: !isOffline,
            sentAt: !isOffline ? nowDT : null,
            evidenceUrl: linkedEvidenceUrl,
          };
          setBodyCamRecordings((prev) => [newCam, ...prev]);
        }
      }

      const newTicket: Ticket = {
        id: ticketId,
        plateNo: plate,
        offenceCode: off.code,
        offenceTitle: off.title,
        assemblyId: activeWarden.assemblyId,
        assemblyName: activeAssembly?.shortName ?? activeWarden.assemblyName,
        zone: input.zone || currentZone,
        wardenId: activeWarden.id,
        wardenName: activeWarden.shortName,
        penaltyGhs: off.penaltyGhs,
        status: input.collectNow ? 'Paid' : 'Pending Payment',
        paymentChannel: input.collectNow ? 'Main Consolidated Bank Account' : null,
        createdAt: nowDT,
        paidAt: input.collectNow ? nowDT : null,
        gpsCoords: '5.5600°N, 0.2057°W',
        notes: input.notes,
        offlineQueued: isOffline,
        smsSent: !isOffline,
        ownerPhone: recipientPhone,
        bodyCamId: linkedBodyCamId,
        bodyCamSentToOwner: Boolean(linkedBodyCamId && !isOffline),
      };

      const smsRecord: SmsAlert = {
        id: `sms-${Date.now()}`,
        ticketId,
        plateNo: plate,
        ownerName: vehicle.ownerName,
        recipientPhone,
        message: formatOwnerSmsMessage({
          ticketId,
          plateNo: plate,
          offenceTitle: off.title,
          zone: newTicket.zone,
          penaltyGhs: off.penaltyGhs,
          paid: input.collectNow,
          evidenceUrl: linkedEvidenceUrl,
        }),
        status: isOffline ? 'Queued (Offline)' : 'Delivered',
        sentAt: nowDT,
        offenceTitle: off.title,
        penaltyGhs: off.penaltyGhs,
        bodyCamId: linkedBodyCamId ?? undefined,
        evidenceUrl: linkedEvidenceUrl,
      };

      setTickets((prev) => [newTicket, ...prev]);
      setSmsAlerts((prev) => [smsRecord, ...prev]);

      // Update signed-in officer's daily stats
      setWardens((ws) =>
        ws.map((w) =>
          w.id === activeWarden.id
            ? {
                ...w,
                ticketsToday: w.ticketsToday + 1,
                collectedGhs: input.collectNow ? w.collectedGhs + off.penaltyGhs : w.collectedGhs,
              }
            : w
        )
      );

      if (isOffline) {
        setDevices((ds) =>
          ds.map((d) =>
            d.id === activeWarden.deviceId
              ? { ...d, pendingSyncCount: d.pendingSyncCount + 1 }
              : d
          )
        );
      }

      addAuditLog({
        actor: input.source === 'Mobile POS' ? activeWarden.name : 'Kwame Asamoah',
        role: input.source === 'Mobile POS' ? 'Field Warden' : 'National Admin',
        action: isOffline
          ? 'Ticket, BodyCam & SMS Queued (Offline)'
          : 'Ticket Issued, BodyCam & SMS Sent',
        targetRef: ticketId,
        details: `${off.title} · ${plate} · GHS ${off.penaltyGhs} · ${
          linkedBodyCamId ? `BodyCam ${linkedBodyCamId} & ` : ''
        }SMS ${isOffline ? 'queued' : 'sent'} to ${recipientPhone}`,
        assemblyName: activeAssembly?.shortName ?? 'Accra Metro',
        category: 'Citation',
      });

      showToast(
        isOffline
          ? `Saved ${ticketId}, BodyCam & owner SMS to Offline Queue`
          : `Citation ${ticketId} issued · BodyCam clip & SMS sent to ${recipientPhone}`,
        isOffline ? 'warning' : 'success'
      );

      return newTicket;
    },
    [
      addAuditLog,
      assemblies,
      bodyCamActive,
      bodyCamRecordings,
      currentZone,
      lookupVehicle,
      lowLightBoost,
      offences,
      posOnline,
      showToast,
      signedInOfficerId,
      tickets.length,
      wardens,
    ]
  );

  const settleTicket = useCallback(
    (ticketId: string, _channel: PaymentChannel = 'Main Consolidated Bank Account') => {
      const target = tickets.find((t) => t.id === ticketId);
      if (!target || target.status === 'Paid') return;

      const consolidatedChannel: PaymentChannel = 'Main Consolidated Bank Account';
      const paidTime = nowDateTimeStr();
      setTickets((prev) =>
        prev.map((t) =>
          t.id === ticketId
            ? { ...t, status: 'Paid', paymentChannel: consolidatedChannel, paidAt: paidTime }
            : t
        )
      );

      setWardens((ws) =>
        ws.map((w) =>
          w.id === target.wardenId
            ? { ...w, collectedGhs: w.collectedGhs + target.penaltyGhs }
            : w
        )
      );

      addAuditLog({
        actor: 'Consolidated Bank Ledger',
        role: 'Direct Treasury Settlement',
        action: 'Payment Settled',
        targetRef: ticketId,
        details: `GHS ${target.penaltyGhs}.00 settled for ${target.plateNo} into Main Consolidated Bank Account (0010-2409-8801-00)`,
        assemblyName: target.assemblyName,
        category: 'Payment',
      });

      showToast(`Ticket ${ticketId} settled to Main Consolidated Bank Account`, 'success');
    },
    [addAuditLog, showToast, tickets]
  );

  const resendSmsAlert = useCallback(
    (ticketId: string, phoneOverride?: string) => {
      const target = tickets.find((t) => t.id === ticketId);
      if (!target) return;
      const vehicle = lookupVehicle(target.plateNo);
      const phone = phoneOverride?.trim() || target.ownerPhone || vehicle.ownerPhone;
      const nowDT = nowDateTimeStr();

      const resent: SmsAlert = {
        id: `sms-${Date.now()}`,
        ticketId: target.id,
        plateNo: target.plateNo,
        ownerName: vehicle.ownerName,
        recipientPhone: phone,
        message: formatOwnerSmsMessage({
          ticketId: target.id,
          plateNo: target.plateNo,
          offenceTitle: target.offenceTitle,
          zone: target.zone,
          penaltyGhs: target.penaltyGhs,
          paid: target.status === 'Paid',
        }),
        status: 'Resent',
        sentAt: nowDT,
        offenceTitle: target.offenceTitle,
        penaltyGhs: target.penaltyGhs,
      };

      setSmsAlerts((prev) => [resent, ...prev]);
      setTickets((prev) =>
        prev.map((t) => (t.id === ticketId ? { ...t, smsSent: true, ownerPhone: phone } : t))
      );

      addAuditLog({
        actor: 'SMS Alert Gateway',
        role: 'Owner Notification',
        action: 'SMS Alert Resent',
        targetRef: target.id,
        details: `Offence SMS resent to ${vehicle.ownerName} (${phone}) for ${target.plateNo}`,
        assemblyName: target.assemblyName,
        category: 'SMS Alert',
      });

      showToast(`SMS Alert sent to ${vehicle.ownerName} (${phone})`, 'success');
    },
    [addAuditLog, lookupVehicle, showToast, tickets]
  );

  const recordGateEvent = useCallback(
    (plateNo: string, gateName: string, direction: 'Entry' | 'Exit', feeGhs: number): GateLogEntry => {
      const activeWarden = wardens.find((w) => w.id === signedInOfficerId) ?? wardens[0];
      const entry: GateLogEntry = {
        id: `gate-${Date.now()}`,
        plateNo: plateNo.trim().toUpperCase(),
        gateName,
        direction,
        timestamp: nowTimeStr(),
        feeGhs,
      };
      setGateLogs((prev) => [entry, ...prev]);
      addAuditLog({
        actor: activeWarden.name,
        role: 'Field Warden',
        action: `Gate ${direction} Recorded`,
        targetRef: entry.plateNo,
        details: `${gateName} · Fee GHS ${feeGhs.toFixed(2)}`,
        assemblyName: activeWarden.assemblyName,
        category: 'Patrol',
      });
      showToast(`Gate ${direction} recorded for ${entry.plateNo}`, 'success');
      return entry;
    },
    [addAuditLog, showToast, signedInOfficerId, wardens]
  );

  const triggerEmergencyDispatch = useCallback(() => {
    const activeWarden = wardens.find((w) => w.id === signedInOfficerId) ?? wardens[0];
    addAuditLog({
      actor: activeWarden.name,
      role: 'Field Warden',
      action: 'Emergency Dispatch Requested',
      targetRef: activeWarden.id,
      details: `SOS Beacon transmitted from ${currentZone} (5.5600°N, 0.2057°W)`,
      assemblyName: activeWarden.assemblyName,
      category: 'System',
    });
    showToast('Emergency Dispatch alerted with GPS coordinates (5.5600°N, 0.2057°W)', 'error');
  }, [addAuditLog, currentZone, showToast, signedInOfficerId, wardens]);

  const toggleWardenStatus = useCallback(
    (wardenId: string) => {
      setWardens((ws) =>
        ws.map((w) => {
          if (w.id !== wardenId) return w;
          const nextStatus =
            w.status === 'Active Patrol'
              ? 'Paused'
              : w.status === 'Paused'
              ? 'Off Duty'
              : 'Active Patrol';
          return { ...w, status: nextStatus };
        })
      );
      showToast(`Updated patrol status for ${wardenId}`, 'info');
    },
    [showToast]
  );

  const addOffenceType = useCallback(
    (offence: Omit<OffenceType, 'id'>) => {
      const created: OffenceType = { ...offence, id: `off-${Date.now()}` };
      setOffences((prev) => [...prev, created]);
      addAuditLog({
        actor: 'Kwame Asamoah',
        role: 'National Admin',
        action: 'Offence Tariff Added',
        targetRef: created.code,
        details: `${created.title} · GHS ${created.penaltyGhs}`,
        assemblyName: 'National Administration',
        category: 'System',
      });
      showToast(`Added offence ${created.code} — ${created.title}`, 'success');
    },
    [addAuditLog, showToast]
  );

  const signInOfficer = useCallback(
    (officerId: string, method: 'pin' | 'fingerprint', pinInput?: string) => {
      const target = wardens.find((w) => w.id.toUpperCase() === officerId.trim().toUpperCase());
      if (!target) {
        return { ok: false, error: `Officer badge ${officerId} not found in registry.` };
      }

      if (method === 'fingerprint') {
        if (target.fingerprintStatus === 'Revoked') {
          return {
            ok: false,
            error: 'Biometric access is revoked for this officer. Sign in with PIN or contact Admin.',
          };
        }
        if (!target.fingerprintEnrolled || target.enrolledFingers.length === 0) {
          return {
            ok: false,
            error: 'No fingerprint template enrolled yet. Use 4-digit PIN or enroll fingerprint first.',
          };
        }
      } else {
        if ((pinInput ?? '').trim() !== target.pinCode) {
          return { ok: false, error: 'Incorrect 4-digit Officer PIN.' };
        }
      }

      setSignedInOfficerId(target.id);
      setCurrentZone(target.zone);
      setPosAuthScreen('none');
      setPosTab('home');
      setWardens((ws) =>
        ws.map((w) => (w.id === target.id ? { ...w, status: 'Active Patrol' } : w))
      );

      addAuditLog({
        actor: target.name,
        role: 'Field Warden',
        action: method === 'fingerprint' ? 'Biometric Sign-In' : 'PIN Sign-In',
        targetRef: target.id,
        details: `${target.name} authenticated via ${
          method === 'fingerprint'
            ? `Fingerprint (${target.fingerprintTemplateId})`
            : '4-Digit Officer PIN'
        } on ${target.deviceId}`,
        assemblyName: target.assemblyName,
        category: method === 'fingerprint' ? 'Biometric' : 'Patrol',
      });

      showToast(`Signed in as ${target.name} (${target.id})`, 'success');
      return { ok: true };
    },
    [addAuditLog, showToast, wardens]
  );

  const signOutOfficer = useCallback(() => {
    const current = wardens.find((w) => w.id === signedInOfficerId);
    if (current) {
      addAuditLog({
        actor: current.name,
        role: 'Field Warden',
        action: 'Terminal Locked / Signed Out',
        targetRef: current.id,
        details: `${current.name} signed out of ${current.deviceId}`,
        assemblyName: current.assemblyName,
        category: 'Patrol',
      });
    }
    setPosAuthScreen('signin');
    showToast('Mobile POS locked · Officer sign-in required', 'info');
  }, [addAuditLog, showToast, signedInOfficerId, wardens]);

  const registerWarden = useCallback(
    (input: {
      name: string;
      badgeId?: string;
      assemblyId: string;
      zone: string;
      shift: string;
      phone: string;
      pinCode: string;
      initialFinger?: { label: FingerLabel; qualityPct: number } | null;
    }): Warden => {
      const asm = assemblies.find((a) => a.id === input.assemblyId) ?? assemblies[0];
      const nextNum = 6100 + wardens.length;
      const badgeId = (input.badgeId?.trim().toUpperCase() || `WT-${nextNum}`).replace(/\s+/g, '');
      const cleanName = input.name.trim().startsWith('Ofc.')
        ? input.name.trim()
        : `Ofc. ${input.name.trim()}`;
      const nameParts = cleanName.replace(/^Ofc\.\s*/i, '').split(/\s+/);
      const shortName =
        nameParts.length >= 2
          ? `Ofc. ${nameParts[0][0].toUpperCase()}. ${nameParts.slice(1).join(' ')}`
          : cleanName;
      const deviceId = `WT-POS-${badgeId.replace('WT-', '')}`;
      const hasFinger = Boolean(input.initialFinger);
      const fingers: EnrolledFinger[] = input.initialFinger
        ? [
            {
              id: `f-${Date.now()}`,
              label: input.initialFinger.label,
              qualityPct: input.initialFinger.qualityPct,
              enrolledAt: nowDateTimeStr(),
            },
          ]
        : [];

      const created: Warden = {
        id: badgeId,
        name: cleanName,
        shortName,
        assemblyId: asm.id,
        assemblyName: asm.name,
        zone: input.zone.trim() || 'Zone 1 — Central Beat',
        shift: input.shift,
        status: 'Active Patrol',
        ticketsToday: 0,
        collectedGhs: 0,
        deviceId,
        gpsCoords: '5.5600°N, 0.2057°W',
        phone: input.phone.trim() || '+233 24 000 0000',
        pinCode: input.pinCode.trim() || '1234',
        fingerprintEnrolled: hasFinger,
        fingerprintStatus: hasFinger ? 'Verified' : 'Pending Enrollment',
        fingerprintTemplateId: hasFinger ? `FP-GH-${badgeId.replace('WT-', '')}-A1` : null,
        enrolledFingers: fingers,
      };

      const newDevice: DeviceTerminal = {
        id: deviceId,
        model: 'Sunmi V2s Plus',
        assignedWardenId: badgeId,
        assignedWardenName: cleanName,
        assemblyName: asm.name,
        batteryPct: 98,
        printerPaired: true,
        online: true,
        pendingSyncCount: 0,
        lastSync: 'Just now',
        firmware: 'POS-GH 3.4.2',
      };

      setWardens((prev) => [created, ...prev]);
      setDevices((prev) => [newDevice, ...prev]);

      addAuditLog({
        actor: 'Kwame Asamoah',
        role: 'National Admin',
        action: 'Warden Registered',
        targetRef: badgeId,
        details: `${cleanName} assigned to ${asm.shortName} (${created.zone}) · Biometric: ${created.fingerprintStatus}`,
        assemblyName: asm.shortName,
        category: hasFinger ? 'Biometric' : 'Patrol',
      });

      showToast(`Registered ${cleanName} (${badgeId})`, 'success');
      return created;
    },
    [addAuditLog, assemblies, showToast, wardens.length]
  );

  const enrollWardenFinger = useCallback(
    (wardenId: string, label: FingerLabel, qualityPct: number) => {
      const target = wardens.find((w) => w.id === wardenId);
      if (!target) return;
      const newFinger: EnrolledFinger = {
        id: `f-${Date.now()}`,
        label,
        qualityPct,
        enrolledAt: nowDateTimeStr(),
      };
      const templateId = target.fingerprintTemplateId ?? `FP-GH-${wardenId.replace('WT-', '')}-A1`;

      setWardens((ws) =>
        ws.map((w) => {
          if (w.id !== wardenId) return w;
          const filtered = w.enrolledFingers.filter((f) => f.label !== label);
          return {
            ...w,
            fingerprintEnrolled: true,
            fingerprintStatus: 'Verified',
            fingerprintTemplateId: templateId,
            enrolledFingers: [...filtered, newFinger],
          };
        })
      );

      addAuditLog({
        actor: 'Biometric Enrollment Unit',
        role: 'Fingerprint Management',
        action: 'Fingerprint Enrolled',
        targetRef: wardenId,
        details: `${label} template captured (${qualityPct}% quality) for ${target.name}`,
        assemblyName: target.assemblyName,
        category: 'Biometric',
      });

      showToast(`${label} enrolled for ${target.name} (${qualityPct}% quality)`, 'success');
    },
    [addAuditLog, showToast, wardens]
  );

  const removeWardenFinger = useCallback(
    (wardenId: string, fingerId: string) => {
      const target = wardens.find((w) => w.id === wardenId);
      if (!target) return;
      setWardens((ws) =>
        ws.map((w) => {
          if (w.id !== wardenId) return w;
          const remaining = w.enrolledFingers.filter((f) => f.id !== fingerId);
          return {
            ...w,
            enrolledFingers: remaining,
            fingerprintEnrolled: remaining.length > 0,
            fingerprintStatus:
              remaining.length > 0
                ? w.fingerprintStatus === 'Revoked'
                  ? 'Revoked'
                  : 'Verified'
                : 'Pending Enrollment',
            fingerprintTemplateId: remaining.length > 0 ? w.fingerprintTemplateId : null,
          };
        })
      );
      showToast(`Removed fingerprint template for ${target.name}`, 'info');
    },
    [showToast, wardens]
  );

  const toggleFingerprintAccess = useCallback(
    (wardenId: string) => {
      const target = wardens.find((w) => w.id === wardenId);
      if (!target) return;
      const nextStatus: Warden['fingerprintStatus'] =
        target.fingerprintStatus === 'Revoked'
          ? target.enrolledFingers.length > 0
            ? 'Verified'
            : 'Pending Enrollment'
          : 'Revoked';

      setWardens((ws) =>
        ws.map((w) => (w.id === wardenId ? { ...w, fingerprintStatus: nextStatus } : w))
      );

      addAuditLog({
        actor: 'Kwame Asamoah',
        role: 'National Admin',
        action:
          nextStatus === 'Revoked' ? 'Fingerprint Access Revoked' : 'Fingerprint Access Restored',
        targetRef: wardenId,
        details: `Biometric sign-in ${
          nextStatus === 'Revoked' ? 'locked' : 'enabled'
        } for ${target.name}`,
        assemblyName: target.assemblyName,
        category: 'Biometric',
      });

      showToast(
        `${target.name} fingerprint status: ${nextStatus}`,
        nextStatus === 'Revoked' ? 'warning' : 'success'
      );
    },
    [addAuditLog, showToast, wardens]
  );

  const resetDemoData = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    setTickets(INITIAL_TICKETS);
    setWardens(INITIAL_WARDENS);
    setOffences(INITIAL_OFFENCES);
    setDevices(INITIAL_DEVICES);
    setAuditLogs(INITIAL_AUDIT_LOGS);
    setSmsAlerts(INITIAL_SMS_ALERTS);
    setBodyCamRecordings(INITIAL_BODYCAM_RECORDINGS);
    setSignedInOfficerId('WT-4092');
    setPosAuthScreen('none');
    setPatrolActive(true);
    setPosOnline(true);
    setBodyCamActive(true);
    setLiveRecordingActive(true);
    setLiveRecordSeconds(18);
    setHdrSharpnessLock(true);
    setLowLightBoost(false);
    showToast('Workspace reset to baseline demonstration dataset', 'info');
  }, [showToast]);

  return (
    <WardenContext.Provider
      value={{
        workspaceMode,
        setWorkspaceMode,
        adminTab,
        setAdminTab,
        posTab,
        setPosTab,
        tickets,
        wardens,
        offences,
        devices,
        assemblies,
        auditLogs,
        smsAlerts,
        gateLogs,
        vehicles: INITIAL_VEHICLES,
        patrolActive,
        togglePatrol,
        patrolSeconds,
        currentZone,
        setCurrentZone,
        posOnline,
        togglePosOnline,
        offlineQueueCount,
        syncOfflineQueue,
        scannedPlate,
        setScannedPlate,
        prefillOffenceCode,
        setPrefillOffenceCode,
        lookupVehicle,
        openCreateViolationForPlate,
        signedInOfficerId,
        posAuthScreen,
        setPosAuthScreen,
        signInOfficer,
        signOutOfficer,
        registerWarden,
        enrollWardenFinger,
        removeWardenFinger,
        toggleFingerprintAccess,
        bodyCamRecordings,
        bodyCamActive,
        toggleBodyCam,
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
        issueTicket,
        settleTicket,
        resendSmsAlert,
        recordGateEvent,
        triggerEmergencyDispatch,
        addAuditLog,
        toggleWardenStatus,
        addOffenceType,
        resetDemoData,
        toastMessage,
        showToast,
      }}
    >
      {children}
    </WardenContext.Provider>
  );
}

export function useWarden() {
  const ctx = useContext(WardenContext);
  if (!ctx) throw new Error('useWarden must be used within WardenProvider');
  return ctx;
}
