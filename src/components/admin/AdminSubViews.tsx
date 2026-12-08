import React, { useState } from 'react';
import { useWarden } from '../../context/WardenContext';
import {
  Ticket,
  TicketStatus,
  CONSOLIDATED_BANK_ACCOUNT,
  FingerLabel,
  Warden,
} from '../../data/wardenData';
import { BiometricScannerPad } from '../BiometricScannerPad';
import { BodyCamDualPlayer } from '../BodyCamDualPlayer';
import { SafeImage } from '../SafeImage';

interface SubViewProps {
  searchQuery: string;
  selectedAssembly: string;
  onSelectTicket: (ticket: Ticket) => void;
}

export const TicketsView: React.FC<SubViewProps> = ({
  searchQuery,
  selectedAssembly,
  onSelectTicket,
}) => {
  const { tickets, offences, issueTicket, currentZone } = useWarden();
  const [statusFilter, setStatusFilter] = useState<'All' | TicketStatus>('All');
  const [showNewForm, setShowNewForm] = useState(false);
  const [newPlate, setNewPlate] = useState('');
  const [newOffence, setNewOffence] = useState(offences[0]?.code ?? 'WT-101');
  const [collectNow, setCollectNow] = useState(false);

  const filtered = tickets.filter((t) => {
    const matchesStatus = statusFilter === 'All' || t.status === statusFilter;
    const matchesAssembly =
      selectedAssembly === 'all' ||
      t.assemblyId === selectedAssembly ||
      t.assemblyName.toLowerCase().includes(selectedAssembly.toLowerCase());
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      t.id.toLowerCase().includes(q) ||
      t.plateNo.toLowerCase().includes(q) ||
      t.wardenName.toLowerCase().includes(q) ||
      t.offenceTitle.toLowerCase().includes(q);
    return matchesStatus && matchesAssembly && matchesSearch;
  });

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlate.trim()) return;
    issueTicket({
      plateNo: newPlate,
      offenceCode: newOffence,
      zone: currentZone,
      collectNow,
      paymentChannel: collectNow ? 'Main Consolidated Bank Account' : undefined,
      source: 'Web Admin',
    });
    setNewPlate('');
    setShowNewForm(false);
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-[28px] leading-[34px] font-bold tracking-[-0.25px] text-on-surface">
            Enforcement Tickets Ledger
          </h1>
          <p className="font-body text-[14px] text-on-surface-variant">
            Manage citations issued across all field POS terminals and administrative overrides.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex rounded bg-surface border border-outline-variant p-1" role="group">
            {(['All', 'Paid', 'Pending Payment', 'Overdue'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded font-label text-[12px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  statusFilter === st
                    ? 'bg-primary text-on-primary'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowNewForm((v) => !v)}
            className="inline-flex items-center gap-2 min-h-[40px] px-4 py-1.5 rounded bg-primary text-on-primary font-label text-[14px] font-semibold whitespace-nowrap shrink-0 hover:opacity-95"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              add_circle
            </span>
            <span>Issue Citation</span>
          </button>
        </div>
      </div>

      {showNewForm && (
        <form
          onSubmit={handleCreate}
          className="bg-surface rounded-md border border-outline-variant p-5 grid grid-cols-1 md:grid-cols-4 gap-4 items-end"
        >
          <label className="flex flex-col gap-1">
            <span className="font-label text-[12px] font-semibold text-on-surface-variant">
              Vehicle Plate No.
            </span>
            <input
              type="text"
              required
              placeholder="e.g. GR-5120-25"
              value={newPlate}
              onChange={(e) => setNewPlate(e.target.value.toUpperCase())}
              className="min-h-[40px] px-3 py-1.5 rounded bg-surface-canvas border border-outline-variant font-mono text-[14px] uppercase focus:border-primary focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-1 md:col-span-2">
            <span className="font-label text-[12px] font-semibold text-on-surface-variant">
              Offence Classification
            </span>
            <select
              value={newOffence}
              onChange={(e) => setNewOffence(e.target.value)}
              className="min-h-[40px] px-3 py-1.5 rounded bg-surface-canvas border border-outline-variant font-body text-[14px] focus:border-primary focus:outline-none"
            >
              {offences.map((o) => (
                <option key={o.id} value={o.code}>
                  {o.code} — {o.title} (GHS {o.penaltyGhs})
                </option>
              ))}
            </select>
          </label>

          <div className="flex items-center gap-3">
            <label className="inline-flex items-center gap-2 text-[13px] font-medium text-on-surface cursor-pointer">
              <input
                type="checkbox"
                checked={collectNow}
                onChange={(e) => setCollectNow(e.target.checked)}
                className="rounded border-outline-variant text-primary focus:ring-primary"
              />
              <span>Paid Now</span>
            </label>
            <button
              type="submit"
              className="flex-1 min-h-[40px] px-4 py-1.5 rounded bg-secondary-accessible text-on-secondary-accessible font-label text-[14px] font-semibold whitespace-nowrap hover:opacity-95"
            >
              Submit
            </button>
          </div>
        </form>
      )}

      <div className="bg-surface rounded-md border border-outline-variant overflow-x-auto">
        {filtered.length === 0 ? (
          <div className="p-10 text-center flex flex-col items-center gap-3">
            <span className="material-symbols-outlined text-[36px] text-outline" aria-hidden="true">
              receipt_long
            </span>
            <p className="font-headline text-[16px] font-bold text-on-surface">
              No matching tickets found
            </p>
            <p className="font-body text-[14px] text-on-surface-variant max-w-md">
              Try clearing your search filter or issue a new citation from this console or the Mobile POS.
            </p>
          </div>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead className="bg-surface-canvas border-b border-outline-variant">
              <tr>
                <th className="px-4 py-3 font-label text-[12px] font-semibold text-on-surface-variant uppercase">
                  Ticket Ref
                </th>
                <th className="px-4 py-3 font-label text-[12px] font-semibold text-on-surface-variant uppercase">
                  Plate No.
                </th>
                <th className="px-4 py-3 font-label text-[12px] font-semibold text-on-surface-variant uppercase">
                  Offence
                </th>
                <th className="px-4 py-3 font-label text-[12px] font-semibold text-on-surface-variant uppercase">
                  Assembly / Warden
                </th>
                <th className="px-4 py-3 font-label text-[12px] font-semibold text-on-surface-variant uppercase">
                  Timestamp
                </th>
                <th className="px-4 py-3 font-label text-[12px] font-semibold text-on-surface-variant uppercase">
                  Penalty
                </th>
                <th className="px-4 py-3 font-label text-[12px] font-semibold text-on-surface-variant uppercase">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {filtered.map((ticket) => (
                <tr
                  key={ticket.id}
                  onClick={() => onSelectTicket(ticket)}
                  className="hover:bg-surface-canvas cursor-pointer transition-colors"
                >
                  <td className="px-4 py-3.5 font-mono text-[12px] font-medium text-primary tabular-nums whitespace-nowrap">
                    {ticket.id}
                    {ticket.offlineQueued && (
                      <span className="ml-2 text-[11px] font-label text-warning">· Queued</span>
                    )}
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
                  <td className="px-4 py-3.5 font-mono text-[12px] text-on-surface-variant tabular-nums whitespace-nowrap">
                    {ticket.createdAt}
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
        )}
      </div>
    </div>
  );
};

export const PaymentsView: React.FC<SubViewProps> = ({ searchQuery, onSelectTicket }) => {
  const { tickets, settleTicket } = useWarden();

  const paidTickets = tickets.filter((t) => t.status === 'Paid');
  const unpaidTickets = tickets.filter((t) => t.status !== 'Paid');
  const q = searchQuery.trim().toLowerCase();

  const filteredPaid = paidTickets.filter(
    (t) => !q || t.id.toLowerCase().includes(q) || t.plateNo.toLowerCase().includes(q)
  );

  const totalSettledLive = paidTickets.reduce((acc, t) => acc + t.penaltyGhs, 0);
  const outstandingLive = unpaidTickets.reduce((acc, t) => acc + t.penaltyGhs, 0);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-headline text-[28px] leading-[34px] font-bold tracking-[-0.25px] text-on-surface">
          Consolidated Bank Settlements
        </h1>
        <p className="font-body text-[14px] text-on-surface-variant">
          All collections route directly into the main consolidated bank account with zero third-party intermediaries.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-surface rounded-md border border-outline-variant p-4 flex flex-col gap-1">
          <span className="font-label text-[12px] font-semibold text-on-surface-variant">
            Settled to Consolidated Account
          </span>
          <span className="font-headline text-[24px] font-bold text-secondary-accessible tabular-nums">
            GHS {totalSettledLive.toLocaleString()}.00
          </span>
          <span className="font-body text-[12px] text-on-surface-variant">
            {paidTickets.length} verified direct bank credits
          </span>
        </div>
        <div className="bg-surface rounded-md border border-outline-variant p-4 flex flex-col gap-1">
          <span className="font-label text-[12px] font-semibold text-on-surface-variant">
            Pending / Overdue Receivables
          </span>
          <span className="font-headline text-[24px] font-bold text-warning tabular-nums">
            GHS {outstandingLive.toLocaleString()}.00
          </span>
          <span className="font-body text-[12px] text-on-surface-variant">
            {unpaidTickets.length} open citations
          </span>
        </div>
        <div className="bg-surface rounded-md border border-outline-variant p-4 flex flex-col gap-1">
          <span className="font-label text-[12px] font-semibold text-on-surface-variant">
            Main Consolidated Bank Account
          </span>
          <span className="font-title text-[14px] font-semibold text-on-surface">
            {CONSOLIDATED_BANK_ACCOUNT.bankName}
          </span>
          <span className="font-mono text-[13px] font-semibold text-primary tabular-nums">
            Acct: {CONSOLIDATED_BANK_ACCOUNT.accountNumber}
          </span>
          <span className="font-body text-[12px] text-secondary-accessible font-semibold">
            Direct Treasury Routing · No 3rd-Party Collectors
          </span>
        </div>
      </div>

      {unpaidTickets.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="font-headline text-[18px] font-bold text-on-surface">
            Awaiting Settlement ({unpaidTickets.length})
          </h2>
          <div className="bg-surface rounded-md border border-outline-variant divide-y divide-outline-variant">
            {unpaidTickets.map((t) => (
              <div
                key={t.id}
                className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-surface-canvas"
              >
                <div
                  onClick={() => onSelectTicket(t)}
                  className="cursor-pointer flex items-center gap-4 min-w-0"
                >
                  <span className="font-mono text-[13px] font-semibold text-primary tabular-nums">
                    {t.id}
                  </span>
                  <span className="font-mono text-[14px] font-semibold text-on-surface">
                    {t.plateNo}
                  </span>
                  <span className="font-body text-[14px] text-on-surface-variant truncate">
                    {t.offenceTitle} · {t.assemblyName}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-[14px] font-semibold text-on-surface tabular-nums">
                    GHS {t.penaltyGhs.toFixed(2)}
                  </span>
                  <button
                    type="button"
                    onClick={() => settleTicket(t.id, 'Main Consolidated Bank Account')}
                    className="min-h-[36px] px-3 py-1.5 rounded bg-secondary-accessible text-on-secondary-accessible font-label text-[12px] font-semibold whitespace-nowrap hover:opacity-95"
                  >
                    Settle to Bank
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="font-headline text-[18px] font-bold text-on-surface">
          Verified Payment Transactions
        </h2>
        <div className="bg-surface rounded-md border border-outline-variant overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-surface-canvas border-b border-outline-variant">
              <tr>
                <th className="px-4 py-3 font-label text-[12px] font-semibold text-on-surface-variant uppercase">
                  Ticket Ref
                </th>
                <th className="px-4 py-3 font-label text-[12px] font-semibold text-on-surface-variant uppercase">
                  Plate No.
                </th>
                <th className="px-4 py-3 font-label text-[12px] font-semibold text-on-surface-variant uppercase">
                  Destination Account
                </th>
                <th className="px-4 py-3 font-label text-[12px] font-semibold text-on-surface-variant uppercase">
                  Settled At
                </th>
                <th className="px-4 py-3 font-label text-[12px] font-semibold text-on-surface-variant uppercase">
                  Amount
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {filteredPaid.map((t) => (
                <tr
                  key={t.id}
                  onClick={() => onSelectTicket(t)}
                  className="hover:bg-surface-canvas cursor-pointer"
                >
                  <td className="px-4 py-3 font-mono text-[12px] text-primary tabular-nums">
                    {t.id}
                  </td>
                  <td className="px-4 py-3 font-mono text-[14px] font-semibold text-on-surface">
                    {t.plateNo}
                  </td>
                  <td className="px-4 py-3 font-body text-[14px] text-on-surface">
                    {t.paymentChannel ?? 'Main Consolidated Bank Account'}
                  </td>
                  <td className="px-4 py-3 font-mono text-[12px] text-on-surface-variant tabular-nums">
                    {t.paidAt ?? t.createdAt}
                  </td>
                  <td className="px-4 py-3 font-body text-[14px] font-semibold text-secondary-accessible tabular-nums">
                    GHS {t.penaltyGhs.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};

export const WardensView: React.FC = () => {
  const { wardens, toggleWardenStatus, setAdminTab, setWorkspaceMode, setPosAuthScreen } =
    useWarden();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-[28px] leading-[34px] font-bold tracking-[-0.25px] text-on-surface">
            Field Wardens &amp; Shift Roster
          </h1>
          <p className="font-body text-[14px] text-on-surface-variant">
            Monitor live patrol status, assigned beat zones, biometric enrollment, and daily shift collections.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setAdminTab('fingerprints')}
            className="inline-flex items-center gap-2 min-h-[40px] px-3.5 py-1.5 rounded bg-surface text-primary border border-outline-variant font-label text-[13px] font-semibold hover:bg-surface-subtle whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              fingerprint
            </span>
            <span>Fingerprint Management</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setPosAuthScreen('signin');
              setWorkspaceMode('pos');
            }}
            className="inline-flex items-center gap-2 min-h-[40px] px-3.5 py-1.5 rounded bg-surface-subtle text-primary font-label text-[13px] font-semibold hover:bg-primary-container whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              login
            </span>
            <span>Officer Sign-In</span>
          </button>
          <button
            type="button"
            onClick={() => setAdminTab('register')}
            className="inline-flex items-center gap-2 min-h-[40px] px-4 py-1.5 rounded bg-primary text-on-primary font-label text-[14px] font-semibold hover:opacity-95 whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              person_add
            </span>
            <span>Register Warden</span>
          </button>
        </div>
      </div>

      <div className="bg-surface rounded-md border border-outline-variant overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead className="bg-surface-canvas border-b border-outline-variant">
            <tr>
              <th className="px-4 py-3 font-label text-[12px] font-semibold text-on-surface-variant uppercase">
                Warden ID
              </th>
              <th className="px-4 py-3 font-label text-[12px] font-semibold text-on-surface-variant uppercase">
                Officer Name
              </th>
              <th className="px-4 py-3 font-label text-[12px] font-semibold text-on-surface-variant uppercase">
                Assembly &amp; Beat Zone
              </th>
              <th className="px-4 py-3 font-label text-[12px] font-semibold text-on-surface-variant uppercase">
                Biometric Auth
              </th>
              <th className="px-4 py-3 font-label text-[12px] font-semibold text-on-surface-variant uppercase">
                Tickets Today
              </th>
              <th className="px-4 py-3 font-label text-[12px] font-semibold text-on-surface-variant uppercase">
                Collected
              </th>
              <th className="px-4 py-3 font-label text-[12px] font-semibold text-on-surface-variant uppercase">
                Patrol State
              </th>
              <th className="px-4 py-3 font-label text-[12px] font-semibold text-on-surface-variant uppercase">
                Action
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-outline-variant">
            {wardens.map((w) => (
              <tr key={w.id} className="hover:bg-surface-canvas">
                <td className="px-4 py-3.5 font-mono text-[13px] text-primary tabular-nums whitespace-nowrap">
                  {w.id}
                </td>
                <td className="px-4 py-3.5 font-title text-[14px] font-semibold text-on-surface">
                  {w.name}
                  <span className="block font-body text-[12px] font-normal text-on-surface-variant">
                    Shift {w.shift} · {w.deviceId}
                  </span>
                </td>
                <td className="px-4 py-3.5 font-body text-[14px] text-on-surface-variant">
                  {w.assemblyName} · {w.zone}
                </td>
                <td className="px-4 py-3.5 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => setAdminTab('fingerprints')}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-label text-[12px] font-semibold ${
                      w.fingerprintStatus === 'Verified'
                        ? 'bg-success-container text-on-success-container'
                        : w.fingerprintStatus === 'Pending Enrollment'
                        ? 'bg-warning-container text-on-warning-container'
                        : 'bg-error-container text-on-error-container'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                      fingerprint
                    </span>
                    <span>
                      {w.fingerprintStatus}
                      {w.enrolledFingers.length > 0 ? ` (${w.enrolledFingers.length})` : ''}
                    </span>
                  </button>
                </td>
                <td className="px-4 py-3.5 font-mono text-[14px] font-semibold text-on-surface tabular-nums">
                  {w.ticketsToday}
                </td>
                <td className="px-4 py-3.5 font-body text-[14px] font-semibold text-secondary-accessible tabular-nums whitespace-nowrap">
                  GHS {w.collectedGhs.toLocaleString()}
                </td>
                <td className="px-4 py-3.5 whitespace-nowrap">
                  <span
                    className={`inline-flex items-center px-3 py-1 rounded-full font-label text-[12px] font-semibold ${
                      w.status === 'Active Patrol'
                        ? 'bg-success-container text-on-success-container'
                        : w.status === 'Paused'
                        ? 'bg-warning-container text-on-warning-container'
                        : 'bg-surface-canvas text-on-surface-variant border border-outline-variant'
                    }`}
                  >
                    {w.status}
                  </span>
                </td>
                <td className="px-4 py-3.5 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleWardenStatus(w.id)}
                    className="min-h-[34px] px-3 py-1 rounded bg-surface text-primary border border-outline-variant font-label text-[12px] font-semibold hover:bg-surface-subtle whitespace-nowrap"
                  >
                    Cycle Status
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const OffencesView: React.FC = () => {
  const { offences, addOffenceType } = useWarden();
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [penalty, setPenalty] = useState('180');
  const [statute, setStatute] = useState('AMA Bye-Law §18');

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !title.trim()) return;
    addOffenceType({
      code: code.trim().toUpperCase(),
      title: title.trim(),
      shortLabel: title.trim().slice(0, 16),
      penaltyGhs: Math.max(20, Number(penalty) || 150),
      statute: statute.trim(),
      active: true,
    });
    setCode('');
    setTitle('');
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-headline text-[28px] leading-[34px] font-bold tracking-[-0.25px] text-on-surface">
          Statutory Offences &amp; Tariff Schedule
        </h1>
        <p className="font-body text-[14px] text-on-surface-variant">
          Standardized municipal parking and traffic violation fines synced to all POS handhelds.
        </p>
      </div>

      <form
        onSubmit={handleAdd}
        className="bg-surface rounded-md border border-outline-variant p-4 grid grid-cols-1 md:grid-cols-5 gap-3 items-end"
      >
        <label className="flex flex-col gap-1">
          <span className="font-label text-[12px] font-semibold text-on-surface-variant">Code</span>
          <input
            type="text"
            required
            placeholder="WT-106"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            className="min-h-[40px] px-3 rounded bg-surface-canvas border border-outline-variant font-mono text-[13px] uppercase focus:border-primary focus:outline-none"
          />
        </label>
        <label className="flex flex-col gap-1 md:col-span-2">
          <span className="font-label text-[12px] font-semibold text-on-surface-variant">
            Offence Title
          </span>
          <input
            type="text"
            required
            placeholder="Bus Lane Obstruction"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="min-h-[40px] px-3 rounded bg-surface-canvas border border-outline-variant font-body text-[14px] focus:border-primary focus:outline-none"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-label text-[12px] font-semibold text-on-surface-variant">
            Penalty (GHS)
          </span>
          <input
            type="number"
            min="20"
            required
            value={penalty}
            onChange={(e) => setPenalty(e.target.value)}
            className="min-h-[40px] px-3 rounded bg-surface-canvas border border-outline-variant font-mono text-[14px] focus:border-primary focus:outline-none"
          />
        </label>
        <button
          type="submit"
          className="min-h-[40px] px-4 rounded bg-primary text-on-primary font-label text-[14px] font-semibold hover:opacity-95"
        >
          Add Tariff
        </button>
      </form>

      <div className="bg-surface rounded-md border border-outline-variant overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead className="bg-surface-canvas border-b border-outline-variant">
            <tr>
              <th className="px-4 py-3 font-label text-[12px] font-semibold text-on-surface-variant uppercase">
                Code
              </th>
              <th className="px-4 py-3 font-label text-[12px] font-semibold text-on-surface-variant uppercase">
                Violation Description
              </th>
              <th className="px-4 py-3 font-label text-[12px] font-semibold text-on-surface-variant uppercase">
                Statute Reference
              </th>
              <th className="px-4 py-3 font-label text-[12px] font-semibold text-on-surface-variant uppercase">
                Fixed Penalty
              </th>
              <th className="px-4 py-3 font-label text-[12px] font-semibold text-on-surface-variant uppercase">
                Status
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-outline-variant">
            {offences.map((o) => (
              <tr key={o.id} className="hover:bg-surface-canvas">
                <td className="px-4 py-3.5 font-mono text-[13px] font-semibold text-primary">
                  {o.code}
                </td>
                <td className="px-4 py-3.5 font-title text-[14px] font-semibold text-on-surface">
                  {o.title}
                </td>
                <td className="px-4 py-3.5 font-body text-[14px] text-on-surface-variant">
                  {o.statute}
                </td>
                <td className="px-4 py-3.5 font-mono text-[14px] font-semibold text-on-surface tabular-nums">
                  GHS {o.penaltyGhs.toFixed(2)}
                </td>
                <td className="px-4 py-3.5">
                  <span className="inline-flex items-center px-3 py-1 rounded-full bg-success-container text-on-success-container font-label text-[12px] font-semibold">
                    Active
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const DevicesView: React.FC = () => {
  const { devices, syncOfflineQueue } = useWarden();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-[28px] leading-[34px] font-bold tracking-[-0.25px] text-on-surface">
            POS Handheld Terminals Fleet
          </h1>
          <p className="font-body text-[14px] text-on-surface-variant">
            Monitor device connectivity, thermal printer pairing, battery health, and offline sync queues.
          </p>
        </div>
        <button
          type="button"
          onClick={() => syncOfflineQueue()}
          className="inline-flex items-center gap-2 min-h-[40px] px-4 py-1.5 rounded bg-secondary-accessible text-on-secondary-accessible font-label text-[14px] font-semibold hover:opacity-95"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            sync
          </span>
          <span>Force Fleet Sync</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {devices.map((dev) => (
          <article
            key={dev.id}
            className="bg-surface rounded-md border border-outline-variant p-4 flex flex-col gap-3"
          >
            <header className="flex items-start justify-between gap-2">
              <div>
                <p className="font-mono text-[14px] font-semibold text-primary">{dev.id}</p>
                <h3 className="font-title text-[15px] font-semibold text-on-surface">{dev.model}</h3>
              </div>
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-label text-[12px] font-semibold ${
                  dev.online
                    ? 'bg-success-container text-on-success-container'
                    : 'bg-warning-container text-on-warning-container'
                }`}
              >
                {dev.online ? 'Online' : 'Offline'}
              </span>
            </header>

            <dl className="grid grid-cols-2 gap-2 bg-surface-canvas rounded p-3 border border-outline-variant text-[12px]">
              <div>
                <dt className="text-on-surface-variant">Assigned Officer</dt>
                <dd className="font-semibold text-on-surface truncate">{dev.assignedWardenName}</dd>
              </div>
              <div>
                <dt className="text-on-surface-variant">Assembly</dt>
                <dd className="font-semibold text-on-surface truncate">{dev.assemblyName}</dd>
              </div>
              <div>
                <dt className="text-on-surface-variant">Battery</dt>
                <dd className="font-mono font-semibold text-on-surface tabular-nums">
                  {dev.batteryPct}%
                </dd>
              </div>
              <div>
                <dt className="text-on-surface-variant">Offline Queue</dt>
                <dd className="font-mono font-semibold text-on-surface tabular-nums">
                  {dev.pendingSyncCount} pending
                </dd>
              </div>
            </dl>

            <footer className="flex items-center justify-between text-[12px] text-on-surface-variant">
              <span>{dev.printerPaired ? 'Thermal Printer Ready' : 'Printer Disconnected'}</span>
              <span className="font-mono">{dev.firmware}</span>
            </footer>
          </article>
        ))}
      </div>
    </div>
  );
};

export const AssembliesView: React.FC<{ onFilterAssembly: (id: string) => void }> = ({
  onFilterAssembly,
}) => {
  const { assemblies } = useWarden();

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-headline text-[28px] leading-[34px] font-bold tracking-[-0.25px] text-on-surface">
          Metropolitan &amp; Municipal Assemblies
        </h1>
        <p className="font-body text-[14px] text-on-surface-variant">
          Regional enforcement performance across participating local assemblies and patrol zones.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {assemblies.map((asm) => (
          <article
            key={asm.id}
            className="bg-surface rounded-md border border-outline-variant p-4 flex flex-col justify-between gap-4"
          >
            <div>
              <span className="font-label text-[12px] text-on-surface-variant">{asm.region} Region</span>
              <h3 className="font-headline text-[16px] font-bold text-on-surface mt-0.5">
                {asm.name}
              </h3>
            </div>

            <div className="flex flex-col gap-2 text-[13px]">
              <div className="flex items-center justify-between">
                <span className="text-on-surface-variant">Revenue</span>
                <span className="font-mono font-semibold text-secondary-accessible tabular-nums">
                  GHS {asm.revenueGhs.toLocaleString()}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-on-surface-variant">Active Wardens</span>
                <span className="font-mono text-on-surface tabular-nums">
                  {asm.activeWardens} / {asm.totalWardens}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-on-surface-variant">Zones</span>
                <span className="font-mono text-on-surface tabular-nums">{asm.zonesCount} Zones</span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-surface-canvas overflow-hidden mt-1">
                <div
                  className="h-full bg-primary rounded-full"
                  style={{ width: `${asm.compliancePct}%` }}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => onFilterAssembly(asm.id)}
              className="w-full min-h-[38px] px-3 py-1.5 rounded bg-surface-subtle text-primary font-label text-[13px] font-semibold hover:bg-primary-container transition-colors"
            >
              Inspect Assembly
            </button>
          </article>
        ))}
      </div>
    </div>
  );
};

export const AuditLogsView: React.FC = () => {
  const { auditLogs } = useWarden();
  const [catFilter, setCatFilter] = useState<string>('All');

  const filtered = auditLogs.filter((l) => catFilter === 'All' || l.category === catFilter);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-[28px] leading-[34px] font-bold tracking-[-0.25px] text-on-surface">
            System Audit Trail
          </h1>
          <p className="font-body text-[14px] text-on-surface-variant">
            Immutable chronological log of citations, settlements, patrol events, and terminal syncs.
          </p>
        </div>

        <div className="inline-flex flex-wrap rounded bg-surface border border-outline-variant p-1">
          {['All', 'Citation', 'Payment', 'SMS Alert', 'Body Camera', 'Biometric', 'Patrol', 'System'].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCatFilter(cat)}
              className={`px-3 py-1.5 rounded font-label text-[12px] font-semibold whitespace-nowrap ${
                catFilter === cat
                  ? 'bg-primary text-on-primary'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-surface rounded-md border border-outline-variant divide-y divide-outline-variant">
        {filtered.map((entry) => (
          <div key={entry.id} className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <span className="font-mono text-[12px] text-on-surface-variant tabular-nums pt-0.5">
                {entry.timestamp}
              </span>
              <div className="min-w-0">
                <p className="font-title text-[14px] font-semibold text-on-surface">
                  {entry.action}{' '}
                  <span className="font-mono text-[12px] text-primary ml-1">{entry.targetRef}</span>
                </p>
                <p className="font-body text-[13px] text-on-surface-variant">{entry.details}</p>
              </div>
            </div>
            <div className="text-right text-[12px] text-on-surface-variant">
              <span className="font-semibold text-on-surface block">{entry.actor}</span>
              <span>
                {entry.role} · {entry.assemblyName}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export const SmsAlertsView: React.FC<{
  searchQuery: string;
  onSelectTicket: (ticket: Ticket) => void;
}> = ({ searchQuery, onSelectTicket }) => {
  const { smsAlerts, tickets, resendSmsAlert } = useWarden();
  const [statusFilter, setStatusFilter] = useState<'All' | 'Delivered' | 'Queued (Offline)'>('All');

  const q = searchQuery.trim().toLowerCase();
  const filtered = smsAlerts.filter((sms) => {
    const matchesStatus =
      statusFilter === 'All' ||
      (statusFilter === 'Delivered'
        ? sms.status === 'Delivered' || sms.status === 'Resent'
        : sms.status === 'Queued (Offline)');
    const matchesSearch =
      !q ||
      sms.plateNo.toLowerCase().includes(q) ||
      sms.ticketId.toLowerCase().includes(q) ||
      sms.ownerName.toLowerCase().includes(q) ||
      sms.recipientPhone.toLowerCase().includes(q);
    return matchesStatus && matchesSearch;
  });

  const deliveredCount = smsAlerts.filter((s) => s.status !== 'Queued (Offline)').length;
  const queuedCount = smsAlerts.filter((s) => s.status === 'Queued (Offline)').length;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-[28px] leading-[34px] font-bold tracking-[-0.25px] text-on-surface">
            Owner SMS Alerts Ledger
          </h1>
          <p className="font-body text-[14px] text-on-surface-variant">
            Automated violation notifications dispatched directly to registered vehicle owners via DVLA contact lookup.
          </p>
        </div>

        <div className="inline-flex rounded bg-surface border border-outline-variant p-1">
          {(['All', 'Delivered', 'Queued (Offline)'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded font-label text-[12px] font-semibold whitespace-nowrap ${
                statusFilter === st
                  ? 'bg-primary text-on-primary'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-surface rounded-md border border-outline-variant p-4 flex flex-col gap-1">
          <span className="font-label text-[12px] font-semibold text-on-surface-variant">
            Total Owner SMS Dispatched
          </span>
          <span className="font-headline text-[24px] font-bold text-primary tabular-nums">
            {smsAlerts.length}
          </span>
          <span className="font-body text-[12px] text-on-surface-variant">
            Auto-triggered on every offence
          </span>
        </div>
        <div className="bg-surface rounded-md border border-outline-variant p-4 flex flex-col gap-1">
          <span className="font-label text-[12px] font-semibold text-on-surface-variant">
            Delivered to Car Owners
          </span>
          <span className="font-headline text-[24px] font-bold text-secondary-accessible tabular-nums">
            {deliveredCount}
          </span>
          <span className="font-body text-[12px] text-on-surface-variant">
            Includes Consolidated Bank payment ref
          </span>
        </div>
        <div className="bg-surface rounded-md border border-outline-variant p-4 flex flex-col gap-1">
          <span className="font-label text-[12px] font-semibold text-on-surface-variant">
            Queued (Offline Terminals)
          </span>
          <span className="font-headline text-[24px] font-bold text-warning tabular-nums">
            {queuedCount}
          </span>
          <span className="font-body text-[12px] text-on-surface-variant">
            Auto-dispatches on POS reconnect
          </span>
        </div>
      </div>

      <div className="bg-surface rounded-md border border-outline-variant divide-y divide-outline-variant">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-[14px] text-on-surface-variant">
            No SMS alerts match your current filter.
          </div>
        ) : (
          filtered.map((sms) => {
            const linkedTicket = tickets.find((t) => t.id === sms.ticketId);
            return (
              <div
                key={sms.id}
                className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-surface-canvas/70"
              >
                <div className="flex flex-col gap-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-mono text-[13px] font-semibold text-on-surface">
                      {sms.plateNo}
                    </span>
                    <button
                      type="button"
                      onClick={() => linkedTicket && onSelectTicket(linkedTicket)}
                      className="font-mono text-[12px] text-primary hover:underline tabular-nums"
                    >
                      {sms.ticketId}
                    </button>
                    <span className="font-title text-[13px] font-semibold text-on-surface">
                      {sms.ownerName}
                    </span>
                    <span className="font-mono text-[12px] text-on-surface-variant tabular-nums">
                      {sms.recipientPhone}
                    </span>
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-label text-[11px] font-semibold ${
                        sms.status === 'Queued (Offline)'
                          ? 'bg-warning-container text-on-warning-container'
                          : 'bg-success-container text-on-success-container'
                      }`}
                    >
                      {sms.status}
                    </span>
                  </div>
                  <p className="font-body text-[13px] text-on-surface-variant bg-surface-canvas border border-outline-variant rounded px-3 py-2">
                    {sms.message}
                  </p>
                </div>

                <div className="flex items-center lg:flex-col lg:items-end justify-between gap-2 shrink-0">
                  <span className="font-mono text-[12px] text-on-surface-variant tabular-nums">
                    {sms.sentAt}
                  </span>
                  <button
                    type="button"
                    onClick={() => resendSmsAlert(sms.ticketId, sms.recipientPhone)}
                    className="min-h-[34px] px-3 py-1 rounded bg-surface-subtle text-primary font-label text-[12px] font-semibold inline-flex items-center gap-1.5 hover:bg-primary-container transition-colors whitespace-nowrap"
                  >
                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                      sms
                    </span>
                    <span>Resend SMS</span>
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

export const WardenRegistrationView: React.FC = () => {
  const {
    assemblies,
    wardens,
    registerWarden,
    setAdminTab,
    setWorkspaceMode,
    setPosAuthScreen,
  } = useWarden();

  const [fullName, setFullName] = useState('');
  const [badgeId, setBadgeId] = useState('');
  const [assemblyId, setAssemblyId] = useState(assemblies[0]?.id ?? 'ama');
  const [zone, setZone] = useState('Zone 2 — Osu Oxford St');
  const [shift, setShift] = useState('07:00 – 15:00');
  const [phone, setPhone] = useState('+233 24 ');
  const [pinCode, setPinCode] = useState('2468');
  const [enrollFingerNow, setEnrollFingerNow] = useState(true);
  const [selectedFinger, setSelectedFinger] = useState<FingerLabel>('Right Thumb');
  const [capturedFinger, setCapturedFinger] = useState<{
    label: FingerLabel;
    qualityPct: number;
  } | null>(null);
  const [createdWarden, setCreatedWarden] = useState<Warden | null>(null);

  const suggestedBadge = `WT-${6100 + wardens.length}`;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) return;
    const cleanPin = pinCode.replace(/\D/g, '').slice(0, 4).padEnd(4, '0');
    const created = registerWarden({
      name: fullName.trim(),
      badgeId: badgeId.trim() || suggestedBadge,
      assemblyId,
      zone: zone.trim(),
      shift,
      phone: phone.trim(),
      pinCode: cleanPin,
      initialFinger: enrollFingerNow ? capturedFinger : null,
    });
    setCreatedWarden(created);
    setFullName('');
    setBadgeId('');
    setCapturedFinger(null);
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-[28px] leading-[34px] font-bold tracking-[-0.25px] text-on-surface">
            Warden Registration &amp; Onboarding
          </h1>
          <p className="font-body text-[14px] text-on-surface-variant">
            Commission new traffic wardens, assign POS handheld terminals, set 4-digit PINs, and enroll biometric fingerprints.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setAdminTab('wardens')}
          className="min-h-[40px] px-3.5 py-1.5 rounded bg-surface text-on-surface border border-outline-variant font-label text-[13px] font-semibold hover:bg-surface-canvas inline-flex items-center gap-1.5"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            arrow_back
          </span>
          <span>Back to Roster</span>
        </button>
      </div>

      {createdWarden && (
        <div className="bg-success-container border border-secondary/40 rounded-md p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="material-symbols-outlined text-[24px] text-secondary-accessible mt-0.5">
              verified_user
            </span>
            <div>
              <p className="font-headline text-[16px] font-bold text-on-success-container">
                {createdWarden.name} Registered ({createdWarden.id})
              </p>
              <p className="font-body text-[13px] text-on-success-container/90">
                Paired Device: <span className="font-mono font-semibold">{createdWarden.deviceId}</span> ·
                PIN: <span className="font-mono font-semibold">{createdWarden.pinCode}</span> ·
                Biometric: <span className="font-semibold">{createdWarden.fingerprintStatus}</span>
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setAdminTab('fingerprints')}
              className="min-h-[38px] px-3 py-1.5 rounded bg-surface text-on-surface border border-outline-variant font-label text-[13px] font-semibold hover:bg-surface-canvas"
            >
              Manage Fingerprints
            </button>
            <button
              type="button"
              onClick={() => {
                setPosAuthScreen('signin');
                setWorkspaceMode('pos');
              }}
              className="min-h-[38px] px-3.5 py-1.5 rounded bg-primary text-on-primary font-label text-[13px] font-semibold hover:opacity-95"
            >
              Test Sign-In on POS
            </button>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 bg-surface rounded-md border border-outline-variant p-5 flex flex-col gap-4">
          <div className="border-b border-outline-variant pb-3">
            <h2 className="font-headline text-[18px] font-bold text-on-surface">
              Officer Credentials &amp; Beat Assignment
            </h2>
            <p className="font-body text-[13px] text-on-surface-variant">
              Each registered warden automatically receives a provisioned Sunmi V2s Plus terminal ID.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="flex flex-col gap-1 sm:col-span-2">
              <span className="font-label text-[13px] font-semibold text-on-surface">
                Officer Full Name *
              </span>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Daniel Kofi Darko"
                className="min-h-[42px] px-3 rounded bg-surface-canvas border border-outline-variant font-body text-[14px] focus:border-primary focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-[13px] font-semibold text-on-surface">
                Badge ID (Optional)
              </span>
              <input
                type="text"
                value={badgeId}
                onChange={(e) => setBadgeId(e.target.value.toUpperCase())}
                placeholder={`Auto: ${suggestedBadge}`}
                className="min-h-[42px] px-3 rounded bg-surface-canvas border border-outline-variant font-mono text-[14px] uppercase focus:border-primary focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-[13px] font-semibold text-on-surface">
                4-Digit Officer Sign-In PIN *
              </span>
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                required
                value={pinCode}
                onChange={(e) => setPinCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="e.g. 2468"
                className="min-h-[42px] px-3 rounded bg-surface-canvas border border-outline-variant font-mono text-[15px] tracking-widest focus:border-primary focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1 sm:col-span-2">
              <span className="font-label text-[13px] font-semibold text-on-surface">
                Assigned Metropolitan / Municipal Assembly
              </span>
              <select
                value={assemblyId}
                onChange={(e) => setAssemblyId(e.target.value)}
                className="min-h-[42px] px-3 rounded bg-surface-canvas border border-outline-variant font-body text-[14px] focus:border-primary focus:outline-none"
              >
                {assemblies.map((asm) => (
                  <option key={asm.id} value={asm.id}>
                    {asm.name} ({asm.region})
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-[13px] font-semibold text-on-surface">
                Patrol Beat Zone
              </span>
              <input
                type="text"
                required
                value={zone}
                onChange={(e) => setZone(e.target.value)}
                placeholder="e.g. Zone 2 — Osu Oxford St"
                className="min-h-[42px] px-3 rounded bg-surface-canvas border border-outline-variant font-body text-[14px] focus:border-primary focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-[13px] font-semibold text-on-surface">
                Duty Shift Window
              </span>
              <select
                value={shift}
                onChange={(e) => setShift(e.target.value)}
                className="min-h-[42px] px-3 rounded bg-surface-canvas border border-outline-variant font-body text-[14px] focus:border-primary focus:outline-none"
              >
                <option value="07:00 – 15:00">Morning Shift (07:00 – 15:00)</option>
                <option value="08:00 – 16:00">Standard Shift (08:00 – 16:00)</option>
                <option value="14:00 – 22:00">Afternoon Shift (14:00 – 22:00)</option>
              </select>
            </label>

            <label className="flex flex-col gap-1 sm:col-span-2">
              <span className="font-label text-[13px] font-semibold text-on-surface">
                Officer Contact Phone
              </span>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+233 24 555 0190"
                className="min-h-[42px] px-3 rounded bg-surface-canvas border border-outline-variant font-mono text-[14px] focus:border-primary focus:outline-none"
              />
            </label>
          </div>
        </section>

        <section className="lg:col-span-5 bg-surface rounded-md border border-outline-variant p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2 border-b border-outline-variant pb-3">
            <div>
              <h2 className="font-headline text-[18px] font-bold text-on-surface">
                Biometric Fingerprint Capture
              </h2>
              <p className="font-body text-[13px] text-on-surface-variant">
                Optional during intake; can also be completed later.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 font-label text-[12px] font-semibold text-on-surface cursor-pointer">
              <input
                type="checkbox"
                checked={enrollFingerNow}
                onChange={(e) => {
                  setEnrollFingerNow(e.target.checked);
                  if (!e.target.checked) setCapturedFinger(null);
                }}
                className="rounded border-outline-variant text-primary"
              />
              <span>Enroll Now</span>
            </label>
          </div>

          {enrollFingerNow ? (
            <BiometricScannerPad
              mode="enroll"
              selectedFinger={selectedFinger}
              onSelectFinger={(finger) => {
                setSelectedFinger(finger);
                setCapturedFinger(null);
              }}
              onComplete={(qualityPct) =>
                setCapturedFinger({ label: selectedFinger, qualityPct })
              }
            />
          ) : (
            <div className="bg-warning-container/40 border border-outline-variant rounded p-4 text-[13px] text-on-surface-variant">
              Officer will be registered as <strong>Pending Enrollment</strong> and can authenticate on POS using their 4-digit PIN until fingerprint capture is completed.
            </div>
          )}

          <button
            type="submit"
            disabled={enrollFingerNow && !capturedFinger}
            className="w-full min-h-[46px] px-4 py-2 rounded bg-secondary-accessible text-on-secondary-accessible font-label text-[14px] font-semibold inline-flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              person_add
            </span>
            <span>
              {enrollFingerNow && !capturedFinger
                ? 'Complete 3-Tap Fingerprint Capture First'
                : 'Complete Warden Registration'}
            </span>
          </button>
        </section>
      </form>
    </div>
  );
};

export const FingerprintManagementView: React.FC<{ searchQuery?: string }> = ({
  searchQuery = '',
}) => {
  const {
    wardens,
    enrollWardenFinger,
    removeWardenFinger,
    toggleFingerprintAccess,
    setAdminTab,
    showToast,
  } = useWarden();

  const [statusFilter, setStatusFilter] = useState<
    'All' | 'Verified' | 'Pending Enrollment' | 'Revoked'
  >('All');
  const [enrollingWardenId, setEnrollingWardenId] = useState<string | null>(null);
  const [selectedFinger, setSelectedFinger] = useState<FingerLabel>('Right Thumb');
  const [verifyingWardenId, setVerifyingWardenId] = useState<string | null>(null);

  const q = searchQuery.trim().toLowerCase();
  const filtered = wardens.filter((w) => {
    const matchesStatus = statusFilter === 'All' || w.fingerprintStatus === statusFilter;
    const matchesQuery =
      !q ||
      w.id.toLowerCase().includes(q) ||
      w.name.toLowerCase().includes(q) ||
      w.assemblyName.toLowerCase().includes(q) ||
      (w.fingerprintTemplateId ?? '').toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  });

  const verifiedCount = wardens.filter((w) => w.fingerprintStatus === 'Verified').length;
  const pendingCount = wardens.filter((w) => w.fingerprintStatus === 'Pending Enrollment').length;
  const revokedCount = wardens.filter((w) => w.fingerprintStatus === 'Revoked').length;

  const enrollingTarget = wardens.find((w) => w.id === enrollingWardenId) ?? null;
  const verifyingTarget = wardens.find((w) => w.id === verifyingWardenId) ?? null;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-[28px] leading-[34px] font-bold tracking-[-0.25px] text-on-surface">
            Fingerprint &amp; Biometric Management
          </h1>
          <p className="font-body text-[14px] text-on-surface-variant">
            Manage optical ridge templates, enroll additional fingers, verify sensor matches, or revoke POS biometric access.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setAdminTab('register')}
          className="inline-flex items-center gap-2 min-h-[40px] px-4 py-1.5 rounded bg-primary text-on-primary font-label text-[14px] font-semibold hover:opacity-95 whitespace-nowrap"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            person_add
          </span>
          <span>Register New Warden</span>
        </button>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-surface rounded-md border border-outline-variant p-4 flex flex-col gap-1">
          <span className="font-label text-[12px] font-semibold text-on-surface-variant">
            Registered Officers
          </span>
          <span className="font-headline text-[24px] font-bold text-on-surface tabular-nums">
            {wardens.length}
          </span>
        </div>
        <div className="bg-surface rounded-md border border-outline-variant p-4 flex flex-col gap-1">
          <span className="font-label text-[12px] font-semibold text-on-surface-variant">
            Biometric Verified
          </span>
          <span className="font-headline text-[24px] font-bold text-secondary-accessible tabular-nums">
            {verifiedCount}
          </span>
        </div>
        <div className="bg-surface rounded-md border border-outline-variant p-4 flex flex-col gap-1">
          <span className="font-label text-[12px] font-semibold text-on-surface-variant">
            Pending Enrollment
          </span>
          <span className="font-headline text-[24px] font-bold text-warning tabular-nums">
            {pendingCount}
          </span>
        </div>
        <div className="bg-surface rounded-md border border-outline-variant p-4 flex flex-col gap-1">
          <span className="font-label text-[12px] font-semibold text-on-surface-variant">
            Revoked Access
          </span>
          <span className="font-headline text-[24px] font-bold text-error tabular-nums">
            {revokedCount}
          </span>
        </div>
      </div>

      {/* Status Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap rounded bg-surface border border-outline-variant p-1">
          {(['All', 'Verified', 'Pending Enrollment', 'Revoked'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded font-label text-[12px] font-semibold whitespace-nowrap ${
                statusFilter === st
                  ? 'bg-primary text-on-primary'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Officer Biometric Templates List */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {filtered.map((w) => (
          <article
            key={w.id}
            className="bg-surface rounded-md border border-outline-variant p-4 flex flex-col justify-between gap-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[13px] font-semibold text-primary">{w.id}</span>
                  <span className="font-mono text-[11px] text-on-surface-variant">
                    {w.deviceId}
                  </span>
                </div>
                <h3 className="font-headline text-[17px] font-bold text-on-surface mt-0.5">
                  {w.name}
                </h3>
                <p className="font-body text-[13px] text-on-surface-variant">
                  {w.assemblyName} · Template:{' '}
                  <span className="font-mono text-[12px]">
                    {w.fingerprintTemplateId ?? 'Not Assigned'}
                  </span>
                </p>
              </div>

              <span
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-label text-[12px] font-semibold shrink-0 ${
                  w.fingerprintStatus === 'Verified'
                    ? 'bg-success-container text-on-success-container'
                    : w.fingerprintStatus === 'Pending Enrollment'
                    ? 'bg-warning-container text-on-warning-container'
                    : 'bg-error-container text-on-error-container'
                }`}
              >
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                  fingerprint
                </span>
                <span>{w.fingerprintStatus}</span>
              </span>
            </div>

            {/* Enrolled Fingers */}
            <div className="bg-surface-canvas rounded border border-outline-variant p-3 flex flex-col gap-2">
              <span className="font-label text-[12px] font-semibold text-on-surface-variant">
                Enrolled Fingers ({w.enrolledFingers.length})
              </span>
              {w.enrolledFingers.length === 0 ? (
                <p className="font-body text-[13px] text-on-surface-variant">
                  No fingerprint templates captured yet. Enroll at least one finger for biometric POS sign-in.
                </p>
              ) : (
                <div className="flex flex-col gap-2">
                  {w.enrolledFingers.map((f) => (
                    <div
                      key={f.id}
                      className="bg-surface rounded border border-outline-variant px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="material-symbols-outlined text-[18px] text-secondary-accessible">
                          fingerprint
                        </span>
                        <div className="min-w-0">
                          <p className="font-title text-[13px] font-semibold text-on-surface">
                            {f.label}
                          </p>
                          <p className="font-mono text-[11px] text-on-surface-variant">
                            Quality {f.qualityPct}% · Enrolled {f.enrolledAt}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeWardenFinger(w.id, f.id)}
                        className="px-2 py-1 rounded text-[11px] font-label font-semibold text-error hover:bg-error-container/50"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Card Actions */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setEnrollingWardenId(w.id);
                  setSelectedFinger('Right Thumb');
                }}
                className="min-h-[36px] px-3 py-1.5 rounded bg-primary text-on-primary font-label text-[12px] font-semibold inline-flex items-center gap-1.5 hover:opacity-95"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  add_circle
                </span>
                <span>Enroll Finger</span>
              </button>

              {w.enrolledFingers.length > 0 && w.fingerprintStatus !== 'Revoked' && (
                <button
                  type="button"
                  onClick={() => setVerifyingWardenId(w.id)}
                  className="min-h-[36px] px-3 py-1.5 rounded bg-surface-subtle text-primary font-label text-[12px] font-semibold inline-flex items-center gap-1.5 hover:bg-primary-container"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    verified
                  </span>
                  <span>Verify Match</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => toggleFingerprintAccess(w.id)}
                className={`min-h-[36px] px-3 py-1.5 rounded border font-label text-[12px] font-semibold ml-auto ${
                  w.fingerprintStatus === 'Revoked'
                    ? 'bg-secondary-accessible text-on-secondary-accessible border-secondary'
                    : 'bg-surface text-error border-outline-variant hover:bg-error-container/40'
                }`}
              >
                {w.fingerprintStatus === 'Revoked' ? 'Restore Access' : 'Revoke Access'}
              </button>
            </div>
          </article>
        ))}
      </div>

      {/* Enroll Finger Modal */}
      {enrollingTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-surface rounded-md border border-outline-variant w-full max-w-[420px] p-5 flex flex-col gap-4 shadow-xl">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-headline text-[18px] font-bold text-on-surface">
                  Enroll Fingerprint Template
                </h3>
                <p className="font-body text-[13px] text-on-surface-variant">
                  {enrollingTarget.name} ({enrollingTarget.id})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEnrollingWardenId(null)}
                className="w-8 h-8 rounded flex items-center justify-center text-on-surface-variant hover:bg-surface-canvas"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <BiometricScannerPad
              mode="enroll"
              selectedFinger={selectedFinger}
              onSelectFinger={setSelectedFinger}
              onComplete={(qualityPct) => {
                enrollWardenFinger(enrollingTarget.id, selectedFinger, qualityPct);
                setTimeout(() => setEnrollingWardenId(null), 500);
              }}
            />
          </div>
        </div>
      )}

      {/* Verify Fingerprint Modal */}
      {verifyingTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-surface rounded-md border border-outline-variant w-full max-w-[400px] p-5 flex flex-col gap-4 shadow-xl">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-headline text-[18px] font-bold text-on-surface">
                  Verify Officer Fingerprint
                </h3>
                <p className="font-body text-[13px] text-on-surface-variant">
                  {verifyingTarget.name} · {verifyingTarget.fingerprintTemplateId}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVerifyingWardenId(null)}
                className="w-8 h-8 rounded flex items-center justify-center text-on-surface-variant hover:bg-surface-canvas"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <BiometricScannerPad
              mode="verify"
              onComplete={(score) => {
                showToast(
                  `Verified ${verifyingTarget.name} template (${score}% match confidence)`,
                  'success'
                );
                setTimeout(() => setVerifyingWardenId(null), 650);
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
};

export const BodyCamEvidenceView: React.FC<{
  searchQuery?: string;
  onSelectTicket: (ticket: Ticket) => void;
}> = ({ searchQuery = '', onSelectTicket }) => {
  const { bodyCamRecordings, tickets, sendBodyCamToOwner } = useWarden();
  const [dispatchFilter, setDispatchFilter] = useState<'All' | 'Sent to Owner' | 'Pending'>('All');
  const [selectedRecId, setSelectedRecId] = useState<string>(bodyCamRecordings[0]?.id ?? '');
  const [recorderOpen, setRecorderOpen] = useState(false);

  const q = searchQuery.trim().toLowerCase();
  const filtered = bodyCamRecordings.filter((r) => {
    const matchesStatus =
      dispatchFilter === 'All' ||
      (dispatchFilter === 'Sent to Owner' ? r.sentToOwner : !r.sentToOwner);
    const matchesQuery =
      !q ||
      r.id.toLowerCase().includes(q) ||
      r.plateNo.toLowerCase().includes(q) ||
      r.wardenName.toLowerCase().includes(q) ||
      r.ownerName.toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  });

  const activeRec =
    bodyCamRecordings.find((r) => r.id === selectedRecId) ?? filtered[0] ?? bodyCamRecordings[0];

  const sentCount = bodyCamRecordings.filter((r) => r.sentToOwner).length;
  const pendingCount = bodyCamRecordings.filter((r) => !r.sentToOwner).length;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-[28px] leading-[34px] font-bold tracking-[-0.25px] text-on-surface">
            Dual-Lens Body Camera Evidence
          </h1>
          <p className="font-body text-[14px] text-on-surface-variant">
            Synchronized 1080p60 HDR recordings capturing both the traffic incident and the enforcing warden, dispatched directly to registered car owners.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setRecorderOpen((v) => !v)}
          className="inline-flex items-center gap-2 min-h-[40px] px-4 py-1.5 rounded bg-primary text-on-primary font-label text-[14px] font-semibold hover:opacity-95 whitespace-nowrap"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            {recorderOpen ? 'play_circle' : 'videocam'}
          </span>
          <span>{recorderOpen ? 'Inspect Selected Clip' : 'Record New Incident'}</span>
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-surface rounded-md border border-outline-variant p-4 flex flex-col gap-1">
          <span className="font-label text-[12px] font-semibold text-on-surface-variant">
            Dual-Lens Clips
          </span>
          <span className="font-headline text-[24px] font-bold text-on-surface tabular-nums">
            {bodyCamRecordings.length}
          </span>
        </div>
        <div className="bg-surface rounded-md border border-outline-variant p-4 flex flex-col gap-1">
          <span className="font-label text-[12px] font-semibold text-on-surface-variant">
            Sent to Car Owners
          </span>
          <span className="font-headline text-[24px] font-bold text-secondary-accessible tabular-nums">
            {sentCount}
          </span>
        </div>
        <div className="bg-surface rounded-md border border-outline-variant p-4 flex flex-col gap-1">
          <span className="font-label text-[12px] font-semibold text-on-surface-variant">
            Pending Owner Dispatch
          </span>
          <span className="font-headline text-[24px] font-bold text-warning tabular-nums">
            {pendingCount}
          </span>
        </div>
        <div className="bg-surface rounded-md border border-outline-variant p-4 flex flex-col gap-1">
          <span className="font-label text-[12px] font-semibold text-on-surface-variant">
            Optical Clarity Rating
          </span>
          <span className="font-headline text-[24px] font-bold text-primary tabular-nums">
            99% HDR
          </span>
        </div>
      </div>

      {/* Dual-Lens Player / Live Recorder */}
      {recorderOpen ? (
        <BodyCamDualPlayer
          mode="live"
          onClipSaved={(rec) => {
            setSelectedRecId(rec.id);
            setRecorderOpen(false);
          }}
        />
      ) : (
        activeRec && <BodyCamDualPlayer mode="playback" recording={activeRec} />
      )}

      {/* Recorded Clips Ledger */}
      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-headline text-[18px] font-bold text-on-surface">
            Recorded Incident &amp; Warden Archive
          </h2>
          <div className="inline-flex rounded bg-surface border border-outline-variant p-1">
            {(['All', 'Sent to Owner', 'Pending'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setDispatchFilter(st)}
                className={`px-3 py-1.5 rounded font-label text-[12px] font-semibold whitespace-nowrap ${
                  dispatchFilter === st
                    ? 'bg-primary text-on-primary'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((rec) => {
            const linkedTicket = tickets.find((t) => t.id === rec.ticketId);
            const selected = activeRec?.id === rec.id && !recorderOpen;
            return (
              <article
                key={rec.id}
                className={`bg-surface rounded-md border p-4 flex flex-col gap-3 transition-colors ${
                  selected ? 'border-primary ring-1 ring-primary/30' : 'border-outline-variant'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[13px] font-semibold text-primary">
                        {rec.id}
                      </span>
                      <span className="font-mono text-[13px] font-semibold text-on-surface">
                        {rec.plateNo}
                      </span>
                      {linkedTicket && (
                        <button
                          type="button"
                          onClick={() => onSelectTicket(linkedTicket)}
                          className="font-mono text-[11px] text-primary hover:underline"
                        >
                          {linkedTicket.id}
                        </button>
                      )}
                    </div>
                    <h3 className="font-title text-[15px] font-semibold text-on-surface mt-0.5">
                      {rec.offenceTitle}
                    </h3>
                    <p className="font-body text-[12px] text-on-surface-variant">
                      {rec.wardenName} · {rec.assemblyName} · {rec.recordedAt}
                    </p>
                  </div>

                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-label text-[11px] font-semibold shrink-0 ${
                      rec.sentToOwner
                        ? 'bg-success-container text-on-success-container'
                        : 'bg-warning-container text-on-warning-container'
                    }`}
                  >
                    {rec.sentToOwner ? 'Sent to Owner' : 'Pending Dispatch'}
                  </span>
                </div>

                {/* Sharp Dual Thumbnails */}
                <div className="grid grid-cols-2 gap-2">
                  <div className="relative h-[96px] rounded overflow-hidden bg-on-surface">
                    <SafeImage
                      src={rec.incidentImage}
                      alt={`Incident lens for ${rec.plateNo}`}
                      fallbackText="INCIDENT"
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-on-surface/85 text-surface font-mono text-[10px]">
                      Incident
                    </span>
                  </div>
                  <div className="relative h-[96px] rounded overflow-hidden bg-on-surface">
                    <SafeImage
                      src={rec.wardenImage}
                      alt={`Warden lens for ${rec.wardenName}`}
                      fallbackText="WARDEN"
                      className="w-full h-full object-cover object-top"
                    />
                    <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-on-surface/85 text-surface font-mono text-[10px]">
                      Warden
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-outline-variant text-[12px]">
                  <span className="text-on-surface-variant">
                    Owner: <strong className="text-on-surface">{rec.ownerName}</strong> ({rec.ownerPhone})
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedRecId(rec.id);
                        setRecorderOpen(false);
                      }}
                      className="min-h-[34px] px-3 py-1 rounded bg-surface-subtle text-primary font-label text-[12px] font-semibold hover:bg-primary-container"
                    >
                      Inspect Dual Video
                    </button>
                    <button
                      type="button"
                      onClick={() => sendBodyCamToOwner(rec.id)}
                      className="min-h-[34px] px-3 py-1 rounded bg-secondary-accessible text-on-secondary-accessible font-label text-[12px] font-semibold hover:opacity-95"
                    >
                      {rec.sentToOwner ? 'Resend to Owner' : 'Send to Owner'}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
};


