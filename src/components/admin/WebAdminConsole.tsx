import React, { useState, useMemo } from 'react';
import { useWarden, AdminNavTab } from '../../context/WardenContext';
import {
  STITCH_IMAGES,
  Ticket,
  WEEKLY_TREND_BY_RANGE,
  CONSOLIDATED_BANK_ACCOUNT,
} from '../../data/wardenData';
import { SafeImage } from '../SafeImage';
import {
  TicketsView,
  PaymentsView,
  WardensView,
  OffencesView,
  DevicesView,
  AssembliesView,
  AuditLogsView,
  SmsAlertsView,
  WardenRegistrationView,
  FingerprintManagementView,
  BodyCamEvidenceView,
} from './AdminSubViews';

interface WebAdminConsoleProps {
  onSelectTicket: (ticket: Ticket) => void;
  compactMode?: boolean;
}

export const WebAdminConsole: React.FC<WebAdminConsoleProps> = ({
  onSelectTicket,
  compactMode = false,
}) => {
  const {
    adminTab,
    setAdminTab,
    workspaceMode,
    setWorkspaceMode,
    tickets,
    wardens,
    devices,
    assemblies,
    auditLogs,
    smsAlerts,
    bodyCamRecordings,
    showToast,
  } = useWarden();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedAssembly, setSelectedAssembly] = useState('all');
  const [timeRange, setTimeRange] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [hoveredBar, setHoveredBar] = useState<string | null>(null);

  // Live synced metrics derived from baseline + newly created/paid tickets
  const metrics = useMemo(() => {
    const newPaidTickets = tickets.filter((t) => t.id.startsWith('WT-2026-08413') || Number(t.id.slice(-5)) >= 8413);
    const liveNewCollected = newPaidTickets
      .filter((t) => t.status === 'Paid')
      .reduce((acc, t) => acc + t.penaltyGhs, 0);
    const liveNewIssued = newPaidTickets.length;
    const liveNewUnpaid = newPaidTickets.filter((t) => t.status !== 'Paid').length;

    const assemblyScale =
      selectedAssembly === 'all'
        ? 1
        : selectedAssembly === 'ama'
        ? 0.34
        : selectedAssembly === 'kma'
        ? 0.24
        : 0.16;

    const baseRev = Math.round(1842600 * assemblyScale) + liveNewCollected;
    const baseToday = Math.round(24850 * assemblyScale) + liveNewCollected;
    const totalViolations = Math.round(14820 * assemblyScale) + liveNewIssued;
    const paidViolations =
      Math.round(11240 * assemblyScale) + newPaidTickets.filter((t) => t.status === 'Paid').length;
    const unpaidViolations = Math.round(3580 * assemblyScale) + liveNewUnpaid;

    const activeWardensCount =
      selectedAssembly === 'all'
        ? 184 + (wardens.find((w) => w.id === 'WT-4092')?.status === 'Active Patrol' ? 0 : -1)
        : Math.round(184 * assemblyScale);
    const totalWardensCount = selectedAssembly === 'all' ? 210 : Math.round(210 * assemblyScale);

    const onlineDevicesCount =
      selectedAssembly === 'all'
        ? 198 + (devices.find((d) => d.id === 'WT-POS-4092')?.online ? 0 : -1)
        : Math.round(198 * assemblyScale);

    return {
      baseRev,
      baseToday,
      totalViolations,
      paidViolations,
      unpaidViolations,
      activeWardensCount,
      totalWardensCount,
      onlineDevicesCount,
    };
  }, [tickets, selectedAssembly, wardens, devices]);

  const trendData = useMemo(() => {
    const scale =
      selectedAssembly === 'all'
        ? 1
        : selectedAssembly === 'ama'
        ? 0.38
        : selectedAssembly === 'kma'
        ? 0.26
        : 0.18;
    const raw = WEEKLY_TREND_BY_RANGE[timeRange];
    const maxVal = Math.max(...raw.map((d) => Math.round(d.issued * scale)), 1);
    return raw.map((d) => {
      const issued = Math.round(d.issued * scale);
      const paid = Math.round(d.paid * scale);
      return {
        label: d.label,
        issued,
        paid,
        issuedPct: Math.max(12, Math.round((issued / maxVal) * 92)),
        paidPct: Math.max(10, Math.round((paid / maxVal) * 92)),
      };
    });
  }, [timeRange, selectedAssembly]);

  const recentFilteredTickets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tickets
      .filter((t) => {
        const matchesAsm =
          selectedAssembly === 'all' ||
          t.assemblyId === selectedAssembly ||
          t.assemblyName.toLowerCase().includes(selectedAssembly.toLowerCase());
        const matchesQuery =
          !q ||
          t.id.toLowerCase().includes(q) ||
          t.plateNo.toLowerCase().includes(q) ||
          t.wardenName.toLowerCase().includes(q) ||
          t.offenceTitle.toLowerCase().includes(q);
        return matchesAsm && matchesQuery;
      })
      .slice(0, 6);
  }, [tickets, selectedAssembly, searchQuery]);

  const handleExportCsv = () => {
    const headers = ['Ticket Ref', 'Plate No', 'Offence', 'Assembly', 'Warden', 'Penalty (GHS)', 'Status', 'Created At'];
    const rows = recentFilteredTickets.map((t) => [
      t.id,
      t.plateNo,
      `"${t.offenceTitle}"`,
      `"${t.assemblyName}"`,
      `"${t.wardenName}"`,
      t.penaltyGhs.toFixed(2),
      t.status,
      t.createdAt,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `warden-tech-enforcement-${timeRange}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${rows.length} enforcement records (${timeRange} report)`, 'success');
  };

  const navItems: Array<{
    id: AdminNavTab;
    label: string;
    icon: string;
    badge?: string;
    badgeTone?: 'blue' | 'green';
  }> = [
    { id: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
    {
      id: 'tickets',
      label: 'Tickets',
      icon: 'confirmation_number',
      badge: String(tickets.length + 41),
      badgeTone: 'blue',
    },
    { id: 'payments', label: 'Payments', icon: 'payments' },
    {
      id: 'sms',
      label: 'SMS Alerts',
      icon: 'sms',
      badge: String(smsAlerts.length),
      badgeTone: 'blue',
    },
    {
      id: 'bodycam',
      label: 'Body Camera',
      icon: 'videocam',
      badge: String(bodyCamRecordings.length),
      badgeTone: 'green',
    },
    { id: 'wardens', label: 'Wardens', icon: 'badge' },
    { id: 'register', label: 'Register Warden', icon: 'person_add' },
    {
      id: 'fingerprints',
      label: 'Fingerprints',
      icon: 'fingerprint',
      badge: `${wardens.filter((w) => w.fingerprintStatus === 'Verified').length}/${wardens.length}`,
      badgeTone: 'green',
    },
    { id: 'offences', label: 'Offences', icon: 'gavel' },
    { id: 'devices', label: 'Devices', icon: 'smartphone' },
    {
      id: 'assemblies',
      label: 'Assemblies',
      icon: 'account_balance',
      badge: String(assemblies.length),
      badgeTone: 'green',
    },
    { id: 'audit', label: 'Audit Logs', icon: 'history' },
  ];

  const pendingNotifications = useMemo(() => {
    const alerts: Array<{ id: string; title: string; detail: string; time: string }> = [];
    const overdue = tickets.filter((t) => t.status === 'Overdue');
    if (overdue.length > 0) {
      alerts.push({
        id: 'n-overdue',
        title: `${overdue.length} Overdue Citations Require Follow-up`,
        detail: `Latest: ${overdue[0].plateNo} (${overdue[0].id})`,
        time: 'Active',
      });
    }
    const latestAudit = auditLogs[0];
    if (latestAudit) {
      alerts.push({
        id: latestAudit.id,
        title: latestAudit.action,
        detail: `${latestAudit.targetRef} · ${latestAudit.details}`,
        time: latestAudit.timestamp,
      });
    }
    return alerts;
  }, [tickets, auditLogs]);

  const SidebarContent = (
    <>
      <div>
        {/* Brand Header */}
        <div className="h-[64px] px-4 border-b border-outline-variant flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="w-[36px] h-[36px] rounded bg-primary text-on-primary inline-flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                local_police
              </span>
            </span>
            <div className="flex flex-col">
              <span className="font-headline text-[16px] font-bold text-on-surface leading-tight whitespace-nowrap">
                Warden Tech
              </span>
              <span className="font-label text-[12px] font-semibold text-secondary-accessible whitespace-nowrap">
                National Admin
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden w-8 h-8 rounded flex items-center justify-center text-on-surface-variant hover:bg-surface-canvas"
            aria-label="Close navigation menu"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* Primary Console Navigation */}
        <nav aria-label="Admin Console Navigation" className="p-3 flex flex-col gap-1">
          {navItems.map((item) => {
            const active = adminTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setAdminTab(item.id);
                  setMobileMenuOpen(false);
                }}
                aria-current={active ? 'page' : undefined}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded font-label text-[14px] font-semibold transition-colors ${
                  active
                    ? 'bg-primary text-on-primary'
                    : 'text-on-surface-variant hover:bg-surface-subtle hover:text-primary'
                }`}
              >
                <span className="flex items-center gap-3">
                  <span
                    className={`material-symbols-outlined text-[20px] ${active ? 'filled' : ''}`}
                    aria-hidden="true"
                  >
                    {item.icon}
                  </span>
                  <span className="whitespace-nowrap">{item.label}</span>
                </span>
                {item.badge && (
                  <span
                    className={`px-2 py-0.5 rounded-full font-label text-[12px] tabular-nums ${
                      active
                        ? 'bg-white/20 text-on-primary'
                        : item.badgeTone === 'green'
                        ? 'bg-secondary-container text-on-secondary-container'
                        : 'bg-surface-subtle text-primary'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Terminal Switcher + Assembly Scope Summary */}
      <div className="p-3 border-t border-outline-variant flex flex-col gap-3">
        {!compactMode && (
          <div className="flex flex-col gap-1.5">
            <span className="font-label text-[11px] font-semibold text-on-surface-variant px-1">
              Workspace Mode
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setWorkspaceMode('pos')}
                className="min-h-[36px] px-2.5 py-1.5 rounded bg-surface-subtle text-primary font-label text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-primary-container transition-colors whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  qr_code_scanner
                </span>
                <span>Mobile POS</span>
              </button>
              <button
                type="button"
                onClick={() => setWorkspaceMode(workspaceMode === 'split' ? 'admin' : 'split')}
                className="min-h-[36px] px-2.5 py-1.5 rounded bg-secondary-container text-on-secondary-container font-label text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-90 transition-opacity whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  splitscreen
                </span>
                <span>Split Sync</span>
              </button>
            </div>
          </div>
        )}

        <div className="bg-surface-canvas rounded p-3 border border-outline-variant flex flex-col gap-0.5">
          <span className="font-label text-[12px] font-semibold text-on-surface-variant">
            Active Scope
          </span>
          <span className="font-title text-[15px] font-semibold text-on-surface">
            National Administration
          </span>
          <span className="font-body text-[13px] text-on-surface-variant">
            {assemblies.length} Assemblies · {assemblies.reduce((sum, a) => sum + a.zonesCount, 0)} Zones
          </span>
        </div>
      </div>
    </>
  );

  return (
    <div className="min-h-screen flex bg-surface-canvas">
      {/* Desktop Collapsible Left Sidebar */}
      <aside
        id="admin-sidebar"
        className={`${
          compactMode ? 'w-[220px]' : 'w-[256px]'
        } shrink-0 bg-surface border-r border-outline-variant hidden lg:flex flex-col justify-between min-h-screen sticky top-0 max-h-screen overflow-y-auto`}
      >
        {SidebarContent}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-on-surface/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-[264px] max-w-[85vw] bg-surface border-r border-outline-variant flex flex-col justify-between h-full overflow-y-auto">
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Sticky Top Navigation Bar */}
        <header className="sticky top-0 z-20 h-[64px] bg-surface border-b border-outline-variant px-4 lg:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-1 max-w-xl min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden w-10 h-10 rounded border border-outline-variant inline-flex items-center justify-center text-on-surface shrink-0"
            >
              <span className="material-symbols-outlined text-[20px]">menu</span>
            </button>

            <label className="w-full relative flex items-center">
              <span className="sr-only">Search tickets, plates, or wardens</span>
              <span
                aria-hidden="true"
                className="material-symbols-outlined text-on-surface-variant text-[20px] absolute left-3 pointer-events-none"
              >
                search
              </span>
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search ticket ref, plate no., or warden..."
                className="w-full min-h-[40px] pl-10 pr-3 py-1.5 rounded bg-surface-canvas text-on-surface border border-outline-variant font-body text-[14px] placeholder:text-outline focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
              />
            </label>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <select
              aria-label="Filter by Assembly"
              value={selectedAssembly}
              onChange={(e) => setSelectedAssembly(e.target.value)}
              className="hidden sm:block min-h-[40px] px-3 py-1.5 rounded bg-surface text-on-surface border border-outline-variant font-label text-[13px] font-semibold focus:border-primary focus:outline-none"
            >
              <option value="all">All Assemblies ({assemblies.length})</option>
              {assemblies.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>

            <div className="relative">
              <button
                type="button"
                onClick={() => setNotificationsOpen((v) => !v)}
                aria-label="Notifications"
                className="relative inline-flex items-center justify-center w-[40px] h-[40px] rounded bg-surface text-on-surface border border-outline-variant hover:bg-surface-subtle transition-colors"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  notifications
                </span>
                <span className="absolute top-1.5 right-1.5 w-[8px] h-[8px] rounded-full bg-error" />
              </button>

              {notificationsOpen && (
                <div className="absolute right-0 mt-2 w-[320px] bg-surface rounded-md border border-outline-variant shadow-lg z-40 overflow-hidden">
                  <div className="px-4 py-3 border-b border-outline-variant flex items-center justify-between">
                    <span className="font-headline text-[14px] font-bold text-on-surface">
                      Operations Alerts
                    </span>
                    <button
                      type="button"
                      onClick={() => setNotificationsOpen(false)}
                      className="text-[12px] font-label text-primary hover:underline"
                    >
                      Close
                    </button>
                  </div>
                  <div className="divide-y divide-outline-variant max-h-[280px] overflow-y-auto">
                    {pendingNotifications.map((n) => (
                      <div key={n.id} className="px-4 py-3 flex flex-col gap-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-title text-[13px] font-semibold text-on-surface">
                            {n.title}
                          </span>
                          <span className="font-mono text-[11px] text-on-surface-variant">
                            {n.time}
                          </span>
                        </div>
                        <p className="font-body text-[12px] text-on-surface-variant">{n.detail}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="hidden md:flex items-center gap-2.5 pl-3 border-l border-outline-variant">
              <SafeImage
                src={STITCH_IMAGES.adminKwameAsamoah}
                alt="Kwame Asamoah"
                fallbackText="KA"
                className="w-[36px] h-[36px] rounded-full object-cover border border-outline-variant shrink-0"
              />
              <div className="flex flex-col">
                <span className="font-label text-[14px] font-semibold text-on-surface leading-tight whitespace-nowrap">
                  Kwame Asamoah
                </span>
                <span className="font-label text-[12px] font-semibold text-on-surface-variant whitespace-nowrap">
                  National Admin
                </span>
              </div>
            </div>
          </div>
        </header>

        {/* Dashboard Body */}
        <main className={`p-4 lg:p-6 flex flex-col gap-6 ${compactMode ? '' : 'pb-44'}`}>
          {adminTab === 'dashboard' && (
            <>
              {/* Page Title & Filter Bar */}
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="font-headline text-[26px] lg:text-[28px] leading-[34px] font-bold tracking-[-0.25px] text-on-surface">
                    Enforcement Operations Overview
                  </h1>
                  <p className="font-body text-[14px] text-on-surface-variant mt-0.5">
                    Real-time monitoring across {assemblies.length} assemblies, {metrics.activeWardensCount} active
                    wardens, and {metrics.onlineDevicesCount} online POS terminals.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <div
                    className="inline-flex rounded bg-surface border border-outline-variant p-1"
                    role="group"
                    aria-label="Timeframe filter"
                  >
                    {(['daily', 'weekly', 'monthly'] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setTimeRange(r)}
                        className={`px-3 py-1 rounded font-label text-[12px] font-semibold capitalize whitespace-nowrap shrink-0 transition-colors ${
                          timeRange === r
                            ? 'bg-primary text-on-primary'
                            : 'text-on-surface-variant hover:text-on-surface'
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={handleExportCsv}
                    className="inline-flex items-center justify-center gap-2 min-h-[40px] px-4 py-1.5 rounded bg-secondary-accessible text-on-secondary-accessible font-label text-[14px] font-semibold whitespace-nowrap shrink-0 hover:opacity-95 transition-opacity"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      download
                    </span>
                    <span>Export Report</span>
                  </button>
                </div>
              </div>

              {/* Primary KPI Grid (4 Columns) */}
              <section
                aria-label="Key Enforcement Metrics"
                className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch"
              >
                <article className="bg-surface rounded-md border border-outline-variant p-4 shadow-[0_2px_8px_rgba(11,28,48,0.04)] flex flex-col justify-between gap-2">
                  <header className="flex items-center justify-between gap-2">
                    <h2 className="font-label text-[12px] font-semibold text-on-surface-variant">
                      Total Revenue
                    </h2>
                    <span className="w-8 h-8 rounded bg-secondary-container text-on-secondary-container inline-flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        account_balance_wallet
                      </span>
                    </span>
                  </header>
                  <div>
                    <p className="font-headline text-[26px] leading-[32px] font-bold text-on-surface tabular-nums">
                      GHS {metrics.baseRev.toLocaleString()}
                    </p>
                    <p className="font-label text-[12px] font-semibold text-secondary-accessible tabular-nums mt-0.5">
                      Today: GHS {metrics.baseToday.toLocaleString()} (+11.4%)
                    </p>
                  </div>
                </article>

                <article className="bg-surface rounded-md border border-outline-variant p-4 shadow-[0_2px_8px_rgba(11,28,48,0.04)] flex flex-col justify-between gap-2">
                  <header className="flex items-center justify-between gap-2">
                    <h2 className="font-label text-[12px] font-semibold text-on-surface-variant">
                      Violations Issued
                    </h2>
                    <span className="w-8 h-8 rounded bg-primary-container text-on-primary-container inline-flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        receipt_long
                      </span>
                    </span>
                  </header>
                  <div>
                    <p className="font-headline text-[26px] leading-[32px] font-bold text-on-surface tabular-nums">
                      {metrics.totalViolations.toLocaleString()}
                    </p>
                    <p className="font-label text-[12px] font-semibold text-on-surface-variant tabular-nums mt-0.5">
                      Paid: {metrics.paidViolations.toLocaleString()} · Unpaid:{' '}
                      {metrics.unpaidViolations.toLocaleString()}
                    </p>
                  </div>
                </article>

                <article className="bg-surface rounded-md border border-outline-variant p-4 shadow-[0_2px_8px_rgba(11,28,48,0.04)] flex flex-col justify-between gap-2">
                  <header className="flex items-center justify-between gap-2">
                    <h2 className="font-label text-[12px] font-semibold text-on-surface-variant">
                      Active Wardens
                    </h2>
                    <span className="w-8 h-8 rounded bg-primary-container text-on-primary-container inline-flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        groups
                      </span>
                    </span>
                  </header>
                  <div>
                    <p className="font-headline text-[26px] leading-[32px] font-bold text-on-surface tabular-nums">
                      {metrics.activeWardensCount}{' '}
                      <span className="text-[14px] text-on-surface-variant font-body font-normal">
                        / {metrics.totalWardensCount}
                      </span>
                    </p>
                    <p className="font-label text-[12px] font-semibold text-secondary-accessible mt-0.5">
                      {((metrics.activeWardensCount / Math.max(1, metrics.totalWardensCount)) * 100).toFixed(1)}%
                      on active patrol
                    </p>
                  </div>
                </article>

                <article className="bg-surface rounded-md border border-outline-variant p-4 shadow-[0_2px_8px_rgba(11,28,48,0.04)] flex flex-col justify-between gap-2">
                  <header className="flex items-center justify-between gap-2">
                    <h2 className="font-label text-[12px] font-semibold text-on-surface-variant">
                      Assemblies &amp; Devices
                    </h2>
                    <span className="w-8 h-8 rounded bg-secondary-container text-on-secondary-container inline-flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        devices
                      </span>
                    </span>
                  </header>
                  <div>
                    <p className="font-headline text-[26px] leading-[32px] font-bold text-on-surface tabular-nums">
                      {selectedAssembly === 'all' ? assemblies.length : '1'}{' '}
                      <span className="text-[14px] text-on-surface-variant font-body font-normal">
                        {selectedAssembly === 'all' ? 'Assemblies' : 'Assembly'}
                      </span>
                    </p>
                    <p className="font-label text-[12px] font-semibold text-on-surface-variant tabular-nums mt-0.5">
                      {metrics.onlineDevicesCount} / {metrics.totalWardensCount} POS Devices Online
                    </p>
                  </div>
                </article>
              </section>

              {/* Analytics Row (Trend Chart + Payment & Assembly Breakdown) */}
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                {/* Ticket & Revenue Trend */}
                <article className="lg:col-span-8 bg-surface rounded-md border border-outline-variant p-5 flex flex-col justify-between gap-5">
                  <header className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h2 className="font-headline text-[18px] font-bold text-on-surface">
                        Ticket Issuance vs. Paid Collections
                      </h2>
                      <p className="font-body text-[14px] text-on-surface-variant">
                        {timeRange === 'daily'
                          ? '7-day operational volume across active assemblies'
                          : timeRange === 'weekly'
                          ? '7-week operational volume across active assemblies'
                          : '7-month operational volume across active assemblies'}
                      </p>
                    </div>
                    <div className="flex items-center gap-4">
                      <span className="inline-flex items-center gap-1.5 font-label text-[12px] font-semibold text-on-surface-variant">
                        <span className="w-2.5 h-2.5 rounded-sm bg-primary" /> Issued Tickets
                      </span>
                      <span className="inline-flex items-center gap-1.5 font-label text-[12px] font-semibold text-on-surface-variant">
                        <span className="w-2.5 h-2.5 rounded-sm bg-secondary" /> Paid Tickets
                      </span>
                    </div>
                  </header>

                  <div className="grid grid-cols-7 gap-3 items-end h-[210px] pt-4 border-b border-outline-variant pb-2">
                    {trendData.map((bar) => (
                      <div
                        key={bar.label}
                        onMouseEnter={() => setHoveredBar(bar.label)}
                        onMouseLeave={() => setHoveredBar(null)}
                        className="relative flex flex-col items-center gap-1.5 h-full justify-end group"
                      >
                        {hoveredBar === bar.label && (
                          <div className="absolute -top-2 z-10 px-2 py-1 rounded bg-on-surface text-surface font-mono text-[11px] whitespace-nowrap shadow-md pointer-events-none tabular-nums">
                            {bar.issued} / {bar.paid} paid
                          </div>
                        )}
                        <div className="w-full flex items-end justify-center gap-1.5 h-[165px]">
                          <div
                            className="w-[14px] sm:w-[16px] bg-primary rounded-t transition-all duration-200 group-hover:opacity-90"
                            style={{ height: `${bar.issuedPct}%` }}
                            title={`${bar.issued} Issued`}
                          />
                          <div
                            className="w-[14px] sm:w-[16px] bg-secondary rounded-t transition-all duration-200 group-hover:opacity-90"
                            style={{ height: `${bar.paidPct}%` }}
                            title={`${bar.paid} Paid`}
                          />
                        </div>
                        <span
                          className={`font-label text-[12px] ${
                            bar.label === 'Today' || bar.label === 'Curr' || bar.label === 'Dec'
                              ? 'text-on-surface font-semibold'
                              : 'text-on-surface-variant font-semibold'
                          }`}
                        >
                          {bar.label}
                        </span>
                      </div>
                    ))}
                  </div>
                </article>

                {/* Consolidated Bank Settlement Card */}
                <article className="lg:col-span-4 bg-surface rounded-md border border-outline-variant p-5 flex flex-col justify-between gap-4">
                  <header>
                    <h2 className="font-headline text-[18px] font-bold text-on-surface">
                      Consolidated Bank Settlement
                    </h2>
                    <p className="font-body text-[14px] text-on-surface-variant">
                      100% direct routing · No third-party collections
                    </p>
                  </header>

                  <div className="bg-surface-canvas rounded border border-outline-variant p-3 flex flex-col gap-1">
                    <span className="font-label text-[12px] font-semibold text-on-surface-variant">
                      Destination Treasury Account
                    </span>
                    <span className="font-title text-[14px] font-semibold text-on-surface">
                      {CONSOLIDATED_BANK_ACCOUNT.bankName}
                    </span>
                    <span className="font-mono text-[13px] font-semibold text-primary tabular-nums">
                      Acct: {CONSOLIDATED_BANK_ACCOUNT.accountNumber}
                    </span>
                  </div>

                  <div className="flex flex-col gap-3">
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center justify-between font-label text-[12px] font-semibold">
                        <span className="text-on-surface">Main Consolidated Bank Account</span>
                        <span className="text-secondary-accessible tabular-nums">100%</span>
                      </div>
                      <div className="w-full h-[8px] rounded-full bg-surface-canvas overflow-hidden">
                        <div className="h-full bg-secondary rounded-full w-full" />
                      </div>
                    </div>

                    <div className="flex flex-col gap-1">
                      <div className="flex items-center justify-between font-label text-[12px] font-semibold">
                        <span className="text-on-surface-variant">Third-Party Collectors</span>
                        <span className="text-on-surface-variant tabular-nums">0%</span>
                      </div>
                      <div className="w-full h-[8px] rounded-full bg-surface-canvas overflow-hidden" />
                    </div>
                  </div>

                  <footer className="pt-3 border-t border-outline-variant flex items-center justify-between">
                    <span className="font-label text-[12px] font-semibold text-on-surface-variant">
                      Top Assembly: Accra Metro
                    </span>
                    <span className="font-label text-[12px] font-semibold text-secondary-accessible tabular-nums">
                      GHS 612,400
                    </span>
                  </footer>
                </article>
              </section>

              {/* Recent Enforcement Activities Table */}
              <section aria-labelledby="recent-activities-heading" className="flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <h2
                    id="recent-activities-heading"
                    className="font-headline text-[18px] font-bold text-on-surface"
                  >
                    Recent Enforcement Activities
                  </h2>
                  <button
                    type="button"
                    onClick={() => setAdminTab('tickets')}
                    className="font-label text-[14px] font-semibold text-primary hover:underline"
                  >
                    View All Tickets
                  </button>
                </div>

                <div className="bg-surface rounded-md border border-outline-variant overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-surface-canvas border-b border-outline-variant">
                      <tr>
                        <th
                          scope="col"
                          className="px-4 py-3 font-label text-[12px] font-semibold text-on-surface-variant uppercase"
                        >
                          Ticket Ref
                        </th>
                        <th
                          scope="col"
                          className="px-4 py-3 font-label text-[12px] font-semibold text-on-surface-variant uppercase"
                        >
                          Plate No.
                        </th>
                        <th
                          scope="col"
                          className="px-4 py-3 font-label text-[12px] font-semibold text-on-surface-variant uppercase"
                        >
                          Offence
                        </th>
                        <th
                          scope="col"
                          className="px-4 py-3 font-label text-[12px] font-semibold text-on-surface-variant uppercase"
                        >
                          Assembly / Warden
                        </th>
                        <th
                          scope="col"
                          className="px-4 py-3 font-label text-[12px] font-semibold text-on-surface-variant uppercase"
                        >
                          Penalty
                        </th>
                        <th
                          scope="col"
                          className="px-4 py-3 font-label text-[12px] font-semibold text-on-surface-variant uppercase"
                        >
                          Status
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant">
                      {recentFilteredTickets.map((ticket) => (
                        <tr
                          key={ticket.id}
                          onClick={() => onSelectTicket(ticket)}
                          className="hover:bg-surface-canvas cursor-pointer transition-colors"
                        >
                          <td className="px-4 py-3.5 font-mono text-[12px] font-medium text-primary tabular-nums whitespace-nowrap">
                            {ticket.id}
                          </td>
                          <td className="px-4 py-3.5 font-mono text-[14px] font-semibold text-on-surface whitespace-nowrap">
                            {ticket.plateNo}
                          </td>
                          <td className="px-4 py-3.5 font-body text-[14px] text-on-surface">
                            {ticket.offenceTitle}
                          </td>
                          <td className="px-4 py-3.5 font-body text-[14px] text-on-surface-variant">
                            {ticket.assemblyName} · {ticket.wardenName}
                          </td>
                          <td className="px-4 py-3.5 font-body text-[14px] text-on-surface tabular-nums whitespace-nowrap">
                            GHS {ticket.penaltyGhs.toFixed(2)}
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-3 py-1 rounded-full font-label text-[12px] font-semibold ${
                                ticket.status === 'Paid'
                                  ? 'bg-success-container text-on-success-container'
                                  : ticket.status === 'Pending Payment'
                                  ? 'bg-warning-container text-on-warning-container'
                                  : 'bg-error-container text-on-error-container'
                              }`}
                            >
                              {ticket.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}

          {adminTab === 'tickets' && (
            <TicketsView
              searchQuery={searchQuery}
              selectedAssembly={selectedAssembly}
              onSelectTicket={onSelectTicket}
            />
          )}
          {adminTab === 'payments' && (
            <PaymentsView
              searchQuery={searchQuery}
              selectedAssembly={selectedAssembly}
              onSelectTicket={onSelectTicket}
            />
          )}
          {adminTab === 'sms' && (
            <SmsAlertsView searchQuery={searchQuery} onSelectTicket={onSelectTicket} />
          )}
          {adminTab === 'bodycam' && (
            <BodyCamEvidenceView searchQuery={searchQuery} onSelectTicket={onSelectTicket} />
          )}
          {adminTab === 'wardens' && <WardensView />}
          {adminTab === 'register' && <WardenRegistrationView />}
          {adminTab === 'fingerprints' && <FingerprintManagementView searchQuery={searchQuery} />}
          {adminTab === 'offences' && <OffencesView />}
          {adminTab === 'devices' && <DevicesView />}
          {adminTab === 'assemblies' && (
            <AssembliesView
              onFilterAssembly={(id) => {
                setSelectedAssembly(id);
                setAdminTab('dashboard');
              }}
            />
          )}
          {adminTab === 'audit' && <AuditLogsView />}
        </main>
      </div>
    </div>
  );
};
