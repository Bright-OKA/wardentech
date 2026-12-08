export const STITCH_IMAGES = {
  officerKwame:
    'https://lh3.googleusercontent.com/aida/ALJJyrDT1hC0f9XXFfvIQOWngnN0NfQe4LhpBL3qwFgSwGjp2jg6LBq8eOECUgjMpPI0WcFOK-hCTBlmd7sihr9S-HAC1PrIgkXaGEhxbwhUXStnw5MYE6Lzbrui96zH2pynL78QQ7KAxjqx6inG1dppePX2mzGzC3XjEkzu2SpPRX9km1jiWKH55_tJBYPoppzjTp_nuexAOgL8WKAl453do2ld-irI9IYr2ZT-mYvwJTuOBMqZlv0-LejD',
  scannedPlateCar:
    'https://lh3.googleusercontent.com/aida/ALJJyrAWy5JbbN4gr_Xo0fku3EcRkqfvKmwSqTg8DvYmkbieb5ozFHUs63xCM8lXZQLYArHMv-tepcB5X3Z5L8TbZPUMcbufv1e4DmAKQPo2a4Un0WSBL27Ij3wK71w-N36YPpOJMrXeH_34dF_dRHZLvvHcSSFYL9v1ndPOipgitfhHGZltkm-gR5g9HJVjt0upM4aaFQQpePhM-6FuPiFSImnBNeiktVmwg-UyK67SQAi4RHpe0-sEPZ37Gi2hwQ',
  adminKwameAsamoah: '/src/assets/images/admin_kwame_asamoah_1796739824728.jpg',
  bodyCamIncident: '/src/assets/images/bodycam_incident_street_1796741292079.jpg',
  bodyCamWarden: '/src/assets/images/bodycam_warden_officer_1796741293125.jpg',
} as const;

export type TicketStatus = 'Paid' | 'Pending Payment' | 'Overdue';
export type PaymentChannel = 'Main Consolidated Bank Account';

export const CONSOLIDATED_BANK_ACCOUNT = {
  accountName: 'National Consolidated Enforcement Revenue Account',
  bankName: 'Bank of Ghana — Consolidated Revenue Fund',
  accountNumber: '0010-2409-8801-00',
  routingCode: 'BOG-GHAC-001',
  settlementMode: 'Direct Consolidated Bank Settlement',
} as const;

export interface Ticket {
  id: string;
  plateNo: string;
  offenceCode: string;
  offenceTitle: string;
  assemblyId: string;
  assemblyName: string;
  zone: string;
  wardenId: string;
  wardenName: string;
  penaltyGhs: number;
  status: TicketStatus;
  paymentChannel: PaymentChannel | null;
  createdAt: string;
  paidAt: string | null;
  gpsCoords: string;
  notes?: string;
  offlineQueued?: boolean;
  smsSent?: boolean;
  ownerPhone?: string;
  bodyCamId?: string | null;
  bodyCamSentToOwner?: boolean;
}

export interface VehicleRecord {
  plateNo: string;
  makeModel: string;
  colorClass: string;
  roadworthy: string;
  roadworthyValid: boolean;
  insurance: string;
  insuranceActive: boolean;
  matchConfidence: number;
  ownerName: string;
  ownerPhone: string;
}

export interface SmsAlert {
  id: string;
  ticketId: string;
  plateNo: string;
  ownerName: string;
  recipientPhone: string;
  message: string;
  status: 'Delivered' | 'Queued (Offline)' | 'Resent';
  sentAt: string;
  offenceTitle: string;
  penaltyGhs: number;
  bodyCamId?: string;
  evidenceUrl?: string;
}

export interface BodyCamRecording {
  id: string;
  ticketId: string | null;
  plateNo: string;
  offenceTitle: string;
  wardenId: string;
  wardenName: string;
  assemblyName: string;
  zone: string;
  gpsCoords: string;
  recordedAt: string;
  durationSec: number;
  resolution: '1080p60 HDR' | '4K30 HDR';
  clarityScore: number;
  hdrSharpness: boolean;
  lowLightEnhanced: boolean;
  incidentImage: string;
  wardenImage: string;
  videoUrl?: string;
  ownerName: string;
  ownerPhone: string;
  sentToOwner: boolean;
  sentAt: string | null;
  evidenceUrl: string;
}

export interface OffenceType {
  id: string;
  code: string;
  title: string;
  shortLabel: string;
  penaltyGhs: number;
  statute: string;
  active: boolean;
}

export type FingerLabel = 'Right Thumb' | 'Left Thumb' | 'Right Index' | 'Left Index';

export interface EnrolledFinger {
  id: string;
  label: FingerLabel;
  qualityPct: number;
  enrolledAt: string;
}

export interface Warden {
  id: string;
  name: string;
  shortName: string;
  assemblyId: string;
  assemblyName: string;
  zone: string;
  shift: string;
  status: 'Active Patrol' | 'Paused' | 'Off Duty';
  ticketsToday: number;
  collectedGhs: number;
  deviceId: string;
  gpsCoords: string;
  phone: string;
  pinCode: string;
  fingerprintEnrolled: boolean;
  fingerprintStatus: 'Verified' | 'Pending Enrollment' | 'Revoked';
  fingerprintTemplateId: string | null;
  enrolledFingers: EnrolledFinger[];
}

export interface DeviceTerminal {
  id: string;
  model: string;
  assignedWardenId: string;
  assignedWardenName: string;
  assemblyName: string;
  batteryPct: number;
  printerPaired: boolean;
  online: boolean;
  pendingSyncCount: number;
  lastSync: string;
  firmware: string;
}

export interface Assembly {
  id: string;
  name: string;
  shortName: string;
  region: string;
  zonesCount: number;
  activeWardens: number;
  totalWardens: number;
  onlineDevices: number;
  totalDevices: number;
  revenueGhs: number;
  compliancePct: number;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  role: string;
  action: string;
  targetRef: string;
  details: string;
  assemblyName: string;
  category:
    | 'Citation'
    | 'Payment'
    | 'Patrol'
    | 'OCR Scan'
    | 'SMS Alert'
    | 'Biometric'
    | 'Body Camera'
    | 'System';
}

export interface NearbyViolation {
  id: string;
  plateNo: string;
  badgeLabel: string;
  severity: 'warning' | 'error';
  location: string;
  distanceMeters: number;
  timeAgo: string;
  offenceCode: string;
}

export interface GateLogEntry {
  id: string;
  plateNo: string;
  gateName: string;
  direction: 'Entry' | 'Exit';
  timestamp: string;
  feeGhs: number;
}

export const INITIAL_ASSEMBLIES: Assembly[] = [
  {
    id: 'ama',
    name: 'Accra Metropolitan Assembly',
    shortName: 'Accra Metro',
    region: 'Greater Accra',
    zonesCount: 8,
    activeWardens: 54,
    totalWardens: 60,
    onlineDevices: 58,
    totalDevices: 60,
    revenueGhs: 612400,
    compliancePct: 84,
  },
  {
    id: 'kma',
    name: 'Kumasi Metropolitan Assembly',
    shortName: 'Kumasi Metro',
    region: 'Ashanti',
    zonesCount: 6,
    activeWardens: 42,
    totalWardens: 48,
    onlineDevices: 46,
    totalDevices: 48,
    revenueGhs: 438900,
    compliancePct: 79,
  },
  {
    id: 'tma',
    name: 'Tema Metropolitan Assembly',
    shortName: 'Tema Metro',
    region: 'Greater Accra',
    zonesCount: 5,
    activeWardens: 28,
    totalWardens: 32,
    onlineDevices: 30,
    totalDevices: 32,
    revenueGhs: 284500,
    compliancePct: 81,
  },
  {
    id: 'stma',
    name: 'Sekondi-Takoradi Metro',
    shortName: 'Takoradi Metro',
    region: 'Western',
    zonesCount: 4,
    activeWardens: 21,
    totalWardens: 24,
    onlineDevices: 22,
    totalDevices: 24,
    revenueGhs: 196200,
    compliancePct: 76,
  },
  {
    id: 'tamale',
    name: 'Tamale Metropolitan Assembly',
    shortName: 'Tamale Metro',
    region: 'Northern',
    zonesCount: 3,
    activeWardens: 15,
    totalWardens: 18,
    onlineDevices: 17,
    totalDevices: 18,
    revenueGhs: 124800,
    compliancePct: 74,
  },
  {
    id: 'ccma',
    name: 'Cape Coast Metropolitan Assembly',
    shortName: 'Cape Coast',
    region: 'Central',
    zonesCount: 3,
    activeWardens: 12,
    totalWardens: 14,
    onlineDevices: 13,
    totalDevices: 14,
    revenueGhs: 98400,
    compliancePct: 77,
  },
  {
    id: 'la',
    name: 'La Dade-Kotopon Municipal',
    shortName: 'La Municipal',
    region: 'Greater Accra',
    zonesCount: 2,
    activeWardens: 7,
    totalWardens: 8,
    onlineDevices: 7,
    totalDevices: 8,
    revenueGhs: 52100,
    compliancePct: 82,
  },
  {
    id: 'korle',
    name: 'Korle Klottey Municipal',
    shortName: 'Korle Klottey',
    region: 'Greater Accra',
    zonesCount: 3,
    activeWardens: 5,
    totalWardens: 6,
    onlineDevices: 5,
    totalDevices: 6,
    revenueGhs: 35300,
    compliancePct: 80,
  },
  {
    id: 'lanmma',
    name: 'La-Nkwantanang Municipal Assembly',
    shortName: 'La-Nkwantanang',
    region: 'Greater Accra',
    zonesCount: 4,
    activeWardens: 11,
    totalWardens: 14,
    onlineDevices: 12,
    totalDevices: 14,
    revenueGhs: 74200,
    compliancePct: 78,
  },
  {
    id: 'gema',
    name: 'Ga East Municipal Assembly (Abokobi)',
    shortName: 'Ga East (Abokobi)',
    region: 'Greater Accra',
    zonesCount: 3,
    activeWardens: 9,
    totalWardens: 12,
    onlineDevices: 10,
    totalDevices: 12,
    revenueGhs: 61800,
    compliancePct: 76,
  },
  {
    id: 'asema',
    name: 'Awutu Senya East Municipal Assembly (Kasoa)',
    shortName: 'Awutu Senya East (Kasoa)',
    region: 'Central',
    zonesCount: 5,
    activeWardens: 16,
    totalWardens: 20,
    onlineDevices: 18,
    totalDevices: 20,
    revenueGhs: 118500,
    compliancePct: 75,
  },
];

export const INITIAL_OFFENCES: OffenceType[] = [
  {
    id: 'off-1',
    code: 'WT-101',
    title: 'Unauthorized Curb Parking',
    shortLabel: 'No Parking',
    penaltyGhs: 150,
    statute: 'AMA Bye-Law §14(2)',
    active: true,
  },
  {
    id: 'off-2',
    code: 'WT-102',
    title: 'Expired Meter / Zone 1',
    shortLabel: 'Expired Meter',
    penaltyGhs: 120,
    statute: 'AMA Bye-Law §09(1)',
    active: true,
  },
  {
    id: 'off-3',
    code: 'WT-103',
    title: 'Commercial Loading Zone',
    shortLabel: 'Loading Zone',
    penaltyGhs: 250,
    statute: 'LI 2180 §41(b)',
    active: true,
  },
  {
    id: 'off-4',
    code: 'WT-104',
    title: 'Double Parking Obstruction',
    shortLabel: 'Double Parking',
    penaltyGhs: 200,
    statute: 'LI 2180 §38(a)',
    active: true,
  },
  {
    id: 'off-5',
    code: 'WT-105',
    title: 'Accessible / Priority Bay Violation',
    shortLabel: 'Priority Bay',
    penaltyGhs: 300,
    statute: 'Act 715 §24',
    active: true,
  },
  {
    id: 'off-6',
    code: 'WT-106',
    title: 'Illegal Parking',
    shortLabel: 'Illegal Parking',
    penaltyGhs: 150,
    statute: 'AMA Bye-Law §12(1)',
    active: true,
  },
  {
    id: 'off-7',
    code: 'WT-107',
    title: 'Double Parking',
    shortLabel: 'Double Parking',
    penaltyGhs: 200,
    statute: 'LI 2180 §38(b)',
    active: true,
  },
  {
    id: 'off-8',
    code: 'WT-108',
    title: 'No Loading',
    shortLabel: 'No Loading',
    penaltyGhs: 220,
    statute: 'AMA Bye-Law §16(3)',
    active: true,
  },
  {
    id: 'off-9',
    code: 'WT-109',
    title: 'No Parking',
    shortLabel: 'No Parking',
    penaltyGhs: 150,
    statute: 'AMA Bye-Law §14(1)',
    active: true,
  },
  {
    id: 'off-10',
    code: 'WT-110',
    title: 'No Pickup',
    shortLabel: 'No Pickup',
    penaltyGhs: 180,
    statute: 'AMA Bye-Law §19(2)',
    active: true,
  },
];

export const INITIAL_VEHICLES: Record<string, VehicleRecord> = {
  'GR-4821-24': {
    plateNo: 'GR-4821-24',
    makeModel: 'Toyota Corolla',
    colorClass: 'Silver · Private',
    roadworthy: 'Valid (Nov 2026)',
    roadworthyValid: true,
    insurance: 'Active Policy',
    insuranceActive: true,
    matchConfidence: 98,
    ownerName: 'Kofi Boateng-Mensah',
    ownerPhone: '+233 24 418 9021',
  },
  'GW-9012-23': {
    plateNo: 'GW-9012-23',
    makeModel: 'Kia Bongo III',
    colorClass: 'White · Commercial',
    roadworthy: 'Valid (Aug 2026)',
    roadworthyValid: true,
    insurance: 'Active Policy',
    insuranceActive: true,
    matchConfidence: 96,
    ownerName: 'Nii Armah Logistics Ltd',
    ownerPhone: '+233 50 782 1140',
  },
  'AS-7730-22': {
    plateNo: 'AS-7730-22',
    makeModel: 'Hyundai Elantra',
    colorClass: 'Graphite · Private',
    roadworthy: 'Renewal Due (Jan 2026)',
    roadworthyValid: false,
    insurance: 'Active Policy',
    insuranceActive: true,
    matchConfidence: 95,
    ownerName: 'Akosua Frimpomaa',
    ownerPhone: '+233 20 845 3319',
  },
  'GE-3319-24': {
    plateNo: 'GE-3319-24',
    makeModel: 'Honda CR-V',
    colorClass: 'Pearl White · Private',
    roadworthy: 'Valid (Dec 2026)',
    roadworthyValid: true,
    insurance: 'Active Policy',
    insuranceActive: true,
    matchConfidence: 99,
    ownerName: 'Dr. Daniel Adjei',
    ownerPhone: '+233 24 912 6704',
  },
  'CR-1045-21': {
    plateNo: 'CR-1045-21',
    makeModel: 'Toyota Hiace',
    colorClass: 'Royal Blue · Commercial',
    roadworthy: 'Valid (Jun 2026)',
    roadworthyValid: true,
    insurance: 'Grace Period',
    insuranceActive: false,
    matchConfidence: 94,
    ownerName: 'Yaw Osei Transport',
    ownerPhone: '+233 54 310 8822',
  },
};

export function formatOwnerSmsMessage(params: {
  ticketId: string;
  plateNo: string;
  offenceTitle: string;
  zone: string;
  penaltyGhs: number;
  paid: boolean;
  evidenceUrl?: string;
}) {
  const videoNote = params.evidenceUrl
    ? ` Dual BodyCam Video (Incident & Warden): ${params.evidenceUrl}.`
    : '';
  if (params.paid) {
    return `WARDEN TECH NOTICE: Offence "${params.offenceTitle}" recorded for ${params.plateNo} at ${params.zone}. Ref: ${params.ticketId}. Fine of GHS ${params.penaltyGhs.toFixed(2)} settled to Main Consolidated Bank Account (${CONSOLIDATED_BANK_ACCOUNT.accountNumber}).${videoNote}`;
  }
  return `WARDEN TECH ALERT: Vehicle ${params.plateNo} cited for "${params.offenceTitle}" at ${params.zone}. Ref: ${params.ticketId}. Penalty: GHS ${params.penaltyGhs.toFixed(2)}. Pay directly to Main Consolidated Bank Account ${CONSOLIDATED_BANK_ACCOUNT.accountNumber} (Bank of Ghana).${videoNote}`;
}

export const INITIAL_BODYCAM_RECORDINGS: BodyCamRecording[] = [
  {
    id: 'BCAM-2026-9041',
    ticketId: 'WT-2026-08412',
    plateNo: 'GR-4821-24',
    offenceTitle: 'Unauthorized Curb Parking',
    wardenId: 'WT-4092',
    wardenName: 'Ofc. Kwame Mensah',
    assemblyName: 'Accra Metro',
    zone: 'Zone 2 — Osu Oxford St',
    gpsCoords: '5.5600°N, 0.2057°W',
    recordedAt: '2026-12-08 09:41',
    durationSec: 42,
    resolution: '1080p60 HDR',
    clarityScore: 99,
    hdrSharpness: true,
    lowLightEnhanced: true,
    incidentImage: '/src/assets/images/bodycam_incident_street_1796741292079.jpg',
    wardenImage: '/src/assets/images/bodycam_warden_officer_1796741293125.jpg',
    ownerName: 'Kofi Boateng-Mensah',
    ownerPhone: '+233 24 418 9021',
    sentToOwner: true,
    sentAt: '2026-12-08 09:42',
    evidenceUrl: 'https://evidence.wardentech.gh/clip/BCAM-2026-9041',
  },
  {
    id: 'BCAM-2026-9040',
    ticketId: 'WT-2026-08411',
    plateNo: 'AS-7730-22',
    offenceTitle: 'Expired Meter / Zone 1',
    wardenId: 'WT-3184',
    wardenName: 'Ofc. Emmanuel Boateng',
    assemblyName: 'Kumasi Metro',
    zone: 'Adum Commercial Zone 1',
    gpsCoords: '6.6918°N, 1.6221°W',
    recordedAt: '2026-12-08 09:17',
    durationSec: 36,
    resolution: '1080p60 HDR',
    clarityScore: 98,
    hdrSharpness: true,
    lowLightEnhanced: true,
    incidentImage: '/src/assets/images/bodycam_incident_street_1796741292079.jpg',
    wardenImage: '/src/assets/images/bodycam_warden_officer_1796741293125.jpg',
    ownerName: 'Akosua Frimpomaa',
    ownerPhone: '+233 20 845 3319',
    sentToOwner: true,
    sentAt: '2026-12-08 09:18',
    evidenceUrl: 'https://evidence.wardentech.gh/clip/BCAM-2026-9040',
  },
  {
    id: 'BCAM-2026-9039',
    ticketId: 'WT-2026-08409',
    plateNo: 'GW-9012-23',
    offenceTitle: 'Commercial Loading Zone',
    wardenId: 'WT-2209',
    wardenName: 'Ofc. Samuel Tetteh',
    assemblyName: 'Tema Metro',
    zone: 'Community 1 Market Hub',
    gpsCoords: '5.6698°N, 0.0166°W',
    recordedAt: '2026-12-06 14:09',
    durationSec: 51,
    resolution: '4K30 HDR',
    clarityScore: 99,
    hdrSharpness: true,
    lowLightEnhanced: true,
    incidentImage: '/src/assets/images/bodycam_incident_street_1796741292079.jpg',
    wardenImage: '/src/assets/images/bodycam_warden_officer_1796741293125.jpg',
    ownerName: 'Nii Armah Logistics Ltd',
    ownerPhone: '+233 50 782 1140',
    sentToOwner: false,
    sentAt: null,
    evidenceUrl: 'https://evidence.wardentech.gh/clip/BCAM-2026-9039',
  },
  {
    id: 'BCAM-2026-9038',
    ticketId: 'WT-2026-08405',
    plateNo: 'GE-3319-24',
    offenceTitle: 'Double Parking Obstruction',
    wardenId: 'WT-4092',
    wardenName: 'Ofc. Kwame Mensah',
    assemblyName: 'Accra Metro',
    zone: 'Zone 1 — Makola Central',
    gpsCoords: '5.5482°N, 0.2102°W',
    recordedAt: '2026-12-08 08:24',
    durationSec: 29,
    resolution: '1080p60 HDR',
    clarityScore: 98,
    hdrSharpness: true,
    lowLightEnhanced: true,
    incidentImage: '/src/assets/images/bodycam_incident_street_1796741292079.jpg',
    wardenImage: '/src/assets/images/bodycam_warden_officer_1796741293125.jpg',
    ownerName: 'Dr. Daniel Adjei',
    ownerPhone: '+233 24 912 6704',
    sentToOwner: true,
    sentAt: '2026-12-08 08:25',
    evidenceUrl: 'https://evidence.wardentech.gh/clip/BCAM-2026-9038',
  },
];

export const INITIAL_SMS_ALERTS: SmsAlert[] = [
  {
    id: 'sms-101',
    ticketId: 'WT-2026-08412',
    plateNo: 'GR-4821-24',
    ownerName: 'Kofi Boateng-Mensah',
    recipientPhone: '+233 24 418 9021',
    message: formatOwnerSmsMessage({
      ticketId: 'WT-2026-08412',
      plateNo: 'GR-4821-24',
      offenceTitle: 'Unauthorized Curb Parking',
      zone: 'Zone 2 — Osu Oxford St',
      penaltyGhs: 150,
      paid: true,
    }),
    status: 'Delivered',
    sentAt: '2026-12-08 09:42',
    offenceTitle: 'Unauthorized Curb Parking',
    penaltyGhs: 150,
  },
  {
    id: 'sms-102',
    ticketId: 'WT-2026-08411',
    plateNo: 'AS-7730-22',
    ownerName: 'Akosua Frimpomaa',
    recipientPhone: '+233 20 845 3319',
    message: formatOwnerSmsMessage({
      ticketId: 'WT-2026-08411',
      plateNo: 'AS-7730-22',
      offenceTitle: 'Expired Meter / Zone 1',
      zone: 'Adum Commercial Zone 1',
      penaltyGhs: 120,
      paid: false,
    }),
    status: 'Delivered',
    sentAt: '2026-12-08 09:18',
    offenceTitle: 'Expired Meter / Zone 1',
    penaltyGhs: 120,
  },
  {
    id: 'sms-103',
    ticketId: 'WT-2026-08409',
    plateNo: 'GW-9012-23',
    ownerName: 'Nii Armah Logistics Ltd',
    recipientPhone: '+233 50 782 1140',
    message: formatOwnerSmsMessage({
      ticketId: 'WT-2026-08409',
      plateNo: 'GW-9012-23',
      offenceTitle: 'Commercial Loading Zone',
      zone: 'Community 1 Market Hub',
      penaltyGhs: 250,
      paid: false,
    }),
    status: 'Delivered',
    sentAt: '2026-12-06 14:10',
    offenceTitle: 'Commercial Loading Zone',
    penaltyGhs: 250,
  },
  {
    id: 'sms-104',
    ticketId: 'WT-2026-08405',
    plateNo: 'GE-3319-24',
    ownerName: 'Dr. Daniel Adjei',
    recipientPhone: '+233 24 912 6704',
    message: formatOwnerSmsMessage({
      ticketId: 'WT-2026-08405',
      plateNo: 'GE-3319-24',
      offenceTitle: 'Double Parking Obstruction',
      zone: 'Zone 1 — Makola Central',
      penaltyGhs: 200,
      paid: true,
    }),
    status: 'Delivered',
    sentAt: '2026-12-08 08:25',
    offenceTitle: 'Double Parking Obstruction',
    penaltyGhs: 200,
  },
  {
    id: 'sms-105',
    ticketId: 'WT-2026-08401',
    plateNo: 'CR-1045-21',
    ownerName: 'Yaw Osei Transport',
    recipientPhone: '+233 54 310 8822',
    message: formatOwnerSmsMessage({
      ticketId: 'WT-2026-08401',
      plateNo: 'CR-1045-21',
      offenceTitle: 'Accessible / Priority Bay Violation',
      zone: 'Kotokuraba Civic Plaza',
      penaltyGhs: 300,
      paid: false,
    }),
    status: 'Delivered',
    sentAt: '2026-12-08 07:55',
    offenceTitle: 'Accessible / Priority Bay Violation',
    penaltyGhs: 300,
  },
];

export const INITIAL_TICKETS: Ticket[] = [
  {
    id: 'WT-2026-08412',
    plateNo: 'GR-4821-24',
    offenceCode: 'WT-101',
    offenceTitle: 'Unauthorized Curb Parking',
    assemblyId: 'ama',
    assemblyName: 'Accra Metro',
    zone: 'Zone 2 — Osu Oxford St',
    wardenId: 'WT-4092',
    wardenName: 'Ofc. K. Mensah',
    penaltyGhs: 150,
    status: 'Paid',
    paymentChannel: 'Main Consolidated Bank Account',
    createdAt: '2026-12-08 09:42',
    paidAt: '2026-12-08 09:45',
    gpsCoords: '5.5600°N, 0.2057°W',
    smsSent: true,
    bodyCamId: 'BCAM-2026-9041',
    bodyCamSentToOwner: true,
  },
  {
    id: 'WT-2026-08411',
    plateNo: 'AS-7730-22',
    offenceCode: 'WT-102',
    offenceTitle: 'Expired Meter / Zone 1',
    assemblyId: 'kma',
    assemblyName: 'Kumasi Metro',
    zone: 'Adum Commercial Zone 1',
    wardenId: 'WT-3184',
    wardenName: 'Ofc. E. Boateng',
    penaltyGhs: 120,
    status: 'Pending Payment',
    paymentChannel: null,
    createdAt: '2026-12-08 09:18',
    paidAt: null,
    gpsCoords: '6.6918°N, 1.6221°W',
    smsSent: true,
    bodyCamId: 'BCAM-2026-9040',
    bodyCamSentToOwner: true,
  },
  {
    id: 'WT-2026-08409',
    plateNo: 'GW-9012-23',
    offenceCode: 'WT-103',
    offenceTitle: 'Commercial Loading Zone',
    assemblyId: 'tma',
    assemblyName: 'Tema Metro',
    zone: 'Community 1 Market Hub',
    wardenId: 'WT-2209',
    wardenName: 'Ofc. S. Tetteh',
    penaltyGhs: 250,
    status: 'Overdue',
    paymentChannel: null,
    createdAt: '2026-12-06 14:10',
    paidAt: null,
    gpsCoords: '5.6698°N, 0.0166°W',
    smsSent: true,
    bodyCamId: 'BCAM-2026-9039',
    bodyCamSentToOwner: false,
  },
  {
    id: 'WT-2026-08405',
    plateNo: 'GE-3319-24',
    offenceCode: 'WT-104',
    offenceTitle: 'Double Parking Obstruction',
    assemblyId: 'ama',
    assemblyName: 'Accra Metro',
    zone: 'Zone 1 — Makola Central',
    wardenId: 'WT-4092',
    wardenName: 'Ofc. K. Mensah',
    penaltyGhs: 200,
    status: 'Paid',
    paymentChannel: 'Main Consolidated Bank Account',
    createdAt: '2026-12-08 08:25',
    paidAt: '2026-12-08 08:31',
    gpsCoords: '5.5482°N, 0.2102°W',
    smsSent: true,
    bodyCamId: 'BCAM-2026-9038',
    bodyCamSentToOwner: true,
  },
  {
    id: 'WT-2026-08401',
    plateNo: 'CR-1045-21',
    offenceCode: 'WT-105',
    offenceTitle: 'Accessible / Priority Bay Violation',
    assemblyId: 'ccma',
    assemblyName: 'Cape Coast',
    zone: 'Kotokuraba Civic Plaza',
    wardenId: 'WT-5112',
    wardenName: 'Ofc. A. Quansah',
    penaltyGhs: 300,
    status: 'Pending Payment',
    paymentChannel: null,
    createdAt: '2026-12-08 07:55',
    paidAt: null,
    gpsCoords: '5.1053°N, 1.2466°W',
    smsSent: true,
  },
  {
    id: 'WT-2025-09184',
    plateNo: 'GR-4821-24',
    offenceCode: 'WT-101',
    offenceTitle: 'No Parking · Osu Oxford St',
    assemblyId: 'ama',
    assemblyName: 'Accra Metro',
    zone: 'Zone 2 — Osu Oxford St',
    wardenId: 'WT-4092',
    wardenName: 'Ofc. K. Mensah',
    penaltyGhs: 150,
    status: 'Overdue',
    paymentChannel: null,
    createdAt: '2025-11-19 16:04',
    paidAt: null,
    gpsCoords: '5.5588°N, 0.1819°W',
    smsSent: true,
  },
  {
    id: 'WT-2025-04190',
    plateNo: 'GR-4821-24',
    offenceCode: 'WT-102',
    offenceTitle: 'Expired Meter · Makola Zone 1',
    assemblyId: 'ama',
    assemblyName: 'Accra Metro',
    zone: 'Zone 1 — Makola Central',
    wardenId: 'WT-4018',
    wardenName: 'Ofc. F. Addo',
    penaltyGhs: 120,
    status: 'Paid',
    paymentChannel: 'Main Consolidated Bank Account',
    createdAt: '2025-08-12 11:20',
    paidAt: '2025-08-12 11:22',
    gpsCoords: '5.5471°N, 0.2098°W',
    smsSent: true,
  },
];

export const INITIAL_WARDENS: Warden[] = [
  {
    id: 'WT-4092',
    name: 'Ofc. Kwame Mensah',
    shortName: 'Ofc. K. Mensah',
    assemblyId: 'ama',
    assemblyName: 'Accra Metro Assembly',
    zone: 'Zone 2 — Osu Oxford St',
    shift: '07:00 – 15:00',
    status: 'Active Patrol',
    ticketsToday: 14,
    collectedGhs: 1650,
    deviceId: 'WT-POS-4092',
    gpsCoords: '5.5600°N, 0.2057°W',
    phone: '+233 24 810 4092',
    pinCode: '4092',
    fingerprintEnrolled: true,
    fingerprintStatus: 'Verified',
    fingerprintTemplateId: 'FP-GH-4092-A1',
    enrolledFingers: [
      { id: 'f-4092-1', label: 'Right Thumb', qualityPct: 98, enrolledAt: '2026-10-14 08:15' },
      { id: 'f-4092-2', label: 'Right Index', qualityPct: 95, enrolledAt: '2026-10-14 08:17' },
    ],
  },
  {
    id: 'WT-3184',
    name: 'Ofc. Emmanuel Boateng',
    shortName: 'Ofc. E. Boateng',
    assemblyId: 'kma',
    assemblyName: 'Kumasi Metro Assembly',
    zone: 'Adum Commercial Zone 1',
    shift: '07:00 – 15:00',
    status: 'Active Patrol',
    ticketsToday: 11,
    collectedGhs: 1320,
    deviceId: 'WT-POS-3184',
    gpsCoords: '6.6918°N, 1.6221°W',
    phone: '+233 20 644 3184',
    pinCode: '3184',
    fingerprintEnrolled: true,
    fingerprintStatus: 'Verified',
    fingerprintTemplateId: 'FP-GH-3184-B2',
    enrolledFingers: [
      { id: 'f-3184-1', label: 'Right Thumb', qualityPct: 96, enrolledAt: '2026-10-18 09:30' },
    ],
  },
  {
    id: 'WT-2209',
    name: 'Ofc. Samuel Tetteh',
    shortName: 'Ofc. S. Tetteh',
    assemblyId: 'tma',
    assemblyName: 'Tema Metro Assembly',
    zone: 'Community 1 Market Hub',
    shift: '07:00 – 15:00',
    status: 'Active Patrol',
    ticketsToday: 9,
    collectedGhs: 1150,
    deviceId: 'WT-POS-2209',
    gpsCoords: '5.6698°N, 0.0166°W',
    phone: '+233 50 391 2209',
    pinCode: '2209',
    fingerprintEnrolled: true,
    fingerprintStatus: 'Verified',
    fingerprintTemplateId: 'FP-GH-2209-C4',
    enrolledFingers: [
      { id: 'f-2209-1', label: 'Right Thumb', qualityPct: 94, enrolledAt: '2026-11-02 10:05' },
      { id: 'f-2209-2', label: 'Left Thumb', qualityPct: 92, enrolledAt: '2026-11-02 10:08' },
    ],
  },
  {
    id: 'WT-4018',
    name: 'Ofc. Florence Addo',
    shortName: 'Ofc. F. Addo',
    assemblyId: 'ama',
    assemblyName: 'Accra Metro Assembly',
    zone: 'Zone 1 — Makola Central',
    shift: '07:00 – 15:00',
    status: 'Paused',
    ticketsToday: 8,
    collectedGhs: 960,
    deviceId: 'WT-POS-4018',
    gpsCoords: '5.5471°N, 0.2098°W',
    phone: '+233 24 720 4018',
    pinCode: '4018',
    fingerprintEnrolled: false,
    fingerprintStatus: 'Pending Enrollment',
    fingerprintTemplateId: null,
    enrolledFingers: [],
  },
  {
    id: 'WT-5112',
    name: 'Ofc. Abena Quansah',
    shortName: 'Ofc. A. Quansah',
    assemblyId: 'ccma',
    assemblyName: 'Cape Coast Metro',
    zone: 'Kotokuraba Civic Plaza',
    shift: '08:00 – 16:00',
    status: 'Active Patrol',
    ticketsToday: 7,
    collectedGhs: 840,
    deviceId: 'WT-POS-5112',
    gpsCoords: '5.1053°N, 1.2466°W',
    phone: '+233 54 198 5112',
    pinCode: '5112',
    fingerprintEnrolled: true,
    fingerprintStatus: 'Verified',
    fingerprintTemplateId: 'FP-GH-5112-D7',
    enrolledFingers: [
      { id: 'f-5112-1', label: 'Right Index', qualityPct: 97, enrolledAt: '2026-11-11 08:40' },
    ],
  },
];

export const INITIAL_DEVICES: DeviceTerminal[] = [
  {
    id: 'WT-POS-4092',
    model: 'Sunmi V2s Plus',
    assignedWardenId: 'WT-4092',
    assignedWardenName: 'Ofc. Kwame Mensah',
    assemblyName: 'Accra Metro Assembly',
    batteryPct: 84,
    printerPaired: true,
    online: true,
    pendingSyncCount: 0,
    lastSync: 'Just now',
    firmware: 'POS-GH 3.4.2',
  },
  {
    id: 'WT-POS-3184',
    model: 'Sunmi V2s Plus',
    assignedWardenId: 'WT-3184',
    assignedWardenName: 'Ofc. Emmanuel Boateng',
    assemblyName: 'Kumasi Metro Assembly',
    batteryPct: 71,
    printerPaired: true,
    online: true,
    pendingSyncCount: 0,
    lastSync: '2m ago',
    firmware: 'POS-GH 3.4.2',
  },
  {
    id: 'WT-POS-2209',
    model: 'Pax A920 Pro',
    assignedWardenId: 'WT-2209',
    assignedWardenName: 'Ofc. Samuel Tetteh',
    assemblyName: 'Tema Metro Assembly',
    batteryPct: 62,
    printerPaired: true,
    online: true,
    pendingSyncCount: 0,
    lastSync: '4m ago',
    firmware: 'POS-GH 3.4.1',
  },
  {
    id: 'WT-POS-4018',
    model: 'Sunmi V2s Plus',
    assignedWardenId: 'WT-4018',
    assignedWardenName: 'Ofc. Florence Addo',
    assemblyName: 'Accra Metro Assembly',
    batteryPct: 39,
    printerPaired: true,
    online: false,
    pendingSyncCount: 2,
    lastSync: '19m ago',
    firmware: 'POS-GH 3.4.2',
  },
  {
    id: 'WT-POS-5112',
    model: 'Pax A920 Pro',
    assignedWardenId: 'WT-5112',
    assignedWardenName: 'Ofc. Abena Quansah',
    assemblyName: 'Cape Coast Metro',
    batteryPct: 91,
    printerPaired: true,
    online: true,
    pendingSyncCount: 0,
    lastSync: '1m ago',
    firmware: 'POS-GH 3.4.2',
  },
];

export const INITIAL_NEARBY_VIOLATIONS: NearbyViolation[] = [
  {
    id: 'nb-1',
    plateNo: 'GR-4821-24',
    badgeLabel: 'No Parking',
    severity: 'warning',
    location: 'Cantonments Rd',
    distanceMeters: 120,
    timeAgo: '6m ago',
    offenceCode: 'WT-101',
  },
  {
    id: 'nb-2',
    plateNo: 'GW-9012-23',
    badgeLabel: 'Loading Zone',
    severity: 'error',
    location: 'Danquah Circle',
    distanceMeters: 310,
    timeAgo: '18m ago',
    offenceCode: 'WT-103',
  },
];

export const INITIAL_AUDIT_LOGS: AuditLogEntry[] = [
  {
    id: 'aud-101',
    timestamp: '09:45:12',
    actor: 'Consolidated Bank Ledger',
    role: 'Direct Treasury Settlement',
    action: 'Payment Settled',
    targetRef: 'WT-2026-08412',
    details: 'GHS 150.00 settled for GR-4821-24 into Main Consolidated Bank Account (0010-2409-8801-00)',
    assemblyName: 'Accra Metro',
    category: 'Payment',
  },
  {
    id: 'aud-102',
    timestamp: '09:42:08',
    actor: 'Ofc. Kwame Mensah',
    role: 'Field Warden',
    action: 'Ticket Issued',
    targetRef: 'WT-2026-08412',
    details: 'Unauthorized Curb Parking · Osu Oxford St (5.5600°N, 0.2057°W)',
    assemblyName: 'Accra Metro',
    category: 'Citation',
  },
  {
    id: 'aud-103',
    timestamp: '09:18:44',
    actor: 'Ofc. Emmanuel Boateng',
    role: 'Field Warden',
    action: 'Ticket Issued',
    targetRef: 'WT-2026-08411',
    details: 'Expired Meter / Zone 1 · AS-7730-22 · SMS notification dispatched',
    assemblyName: 'Kumasi Metro',
    category: 'Citation',
  },
  {
    id: 'aud-104',
    timestamp: '08:31:19',
    actor: 'Consolidated Bank Ledger',
    role: 'Direct Treasury Settlement',
    action: 'Payment Settled',
    targetRef: 'WT-2026-08405',
    details: 'GHS 200.00 settled for GE-3319-24 into Main Consolidated Bank Account (0010-2409-8801-00)',
    assemblyName: 'Accra Metro',
    category: 'Payment',
  },
  {
    id: 'aud-105',
    timestamp: '07:00:05',
    actor: 'Ofc. Kwame Mensah',
    role: 'Field Warden',
    action: 'Patrol Session Started',
    targetRef: 'WT-4092',
    details: 'Shift 07:00 – 15:00 initiated at Zone 2 — Osu Oxford St',
    assemblyName: 'Accra Metro',
    category: 'Patrol',
  },
];

export const WEEKLY_TREND_BY_RANGE = {
  daily: [
    { label: 'Mon', issued: 240, paid: 185 },
    { label: 'Tue', issued: 290, paid: 236 },
    { label: 'Wed', issued: 324, paid: 270 },
    { label: 'Thu', issued: 262, paid: 216 },
    { label: 'Fri', issued: 356, paid: 302 },
    { label: 'Sat', issued: 212, paid: 178 },
    { label: 'Today', issued: 164, paid: 142 },
  ],
  weekly: [
    { label: 'Wk 1', issued: 1420, paid: 1110 },
    { label: 'Wk 2', issued: 1680, paid: 1340 },
    { label: 'Wk 3', issued: 1590, paid: 1295 },
    { label: 'Wk 4', issued: 1840, paid: 1510 },
    { label: 'Wk 5', issued: 1750, paid: 1440 },
    { label: 'Wk 6', issued: 1920, paid: 1615 },
    { label: 'Curr', issued: 1848, paid: 1529 },
  ],
  monthly: [
    { label: 'Jun', issued: 5820, paid: 4390 },
    { label: 'Jul', issued: 6210, paid: 4820 },
    { label: 'Aug', issued: 6490, paid: 5110 },
    { label: 'Sep', issued: 6180, paid: 4950 },
    { label: 'Oct', issued: 6840, paid: 5420 },
    { label: 'Nov', issued: 7120, paid: 5690 },
    { label: 'Dec', issued: 7410, paid: 5980 },
  ],
};

export const OsuZones = [
  'Zone 2 — Osu Oxford St',
  'Zone 1 — Makola Central',
  'Zone 3 — Cantonments Rd',
  'Zone 4 — Ring Road East',
  'Zone 5 — Airport Residential',
];
