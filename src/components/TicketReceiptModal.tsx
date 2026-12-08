import React, { useState } from 'react';
import { Ticket, CONSOLIDATED_BANK_ACCOUNT } from '../data/wardenData';
import { useWarden } from '../context/WardenContext';
import { BodyCamDualPlayer } from './BodyCamDualPlayer';
import { SafeImage } from './SafeImage';

interface TicketReceiptModalProps {
  ticket: Ticket | null;
  onClose: () => void;
}

export const TicketReceiptModal: React.FC<TicketReceiptModalProps> = ({ ticket, onClose }) => {
  const {
    settleTicket,
    resendSmsAlert,
    lookupVehicle,
    smsAlerts,
    bodyCamRecordings,
    sendBodyCamToOwner,
    showToast,
  } = useWarden();
  const [printSuccess, setPrintSuccess] = useState(false);
  const [expandVideo, setExpandVideo] = useState(false);

  if (!ticket) return null;

  const ownerInfo = lookupVehicle(ticket.plateNo);
  const latestSms = smsAlerts.find((s) => s.ticketId === ticket.id);
  const recipientPhone = ticket.ownerPhone || ownerInfo.ownerPhone;
  const linkedBodyCam =
    bodyCamRecordings.find((b) => b.id === ticket.bodyCamId || b.ticketId === ticket.id) ?? null;

  const statusBadge =
    ticket.status === 'Paid'
      ? 'bg-success-container text-on-success-container'
      : ticket.status === 'Pending Payment'
      ? 'bg-warning-container text-on-warning-container'
      : 'bg-error-container text-on-error-container';

  const handlePrint = () => {
    setPrintSuccess(true);
    showToast(`Thermal receipt sent to Bluetooth Printer for ${ticket.id}`, 'success');
    setTimeout(() => setPrintSuccess(false), 2500);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/50 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ticket-modal-title"
    >
      <div className="bg-surface rounded-md border border-outline-variant w-full max-w-[480px] shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
        <header className="px-5 py-4 bg-primary text-on-primary flex items-center justify-between gap-3">
          <div>
            <p className="font-label text-[12px] text-on-primary/80">Official Municipal Citation</p>
            <h3 id="ticket-modal-title" className="font-mono text-[15px] font-semibold tabular-nums">
              {ticket.id}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close ticket details"
            className="w-9 h-9 rounded flex items-center justify-center hover:bg-white/15 transition-colors"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        <div className="p-5 overflow-y-auto flex flex-col gap-4">
          {/* Thermal Ticket Summary */}
          <div className="bg-surface-canvas rounded border border-outline-variant p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2 border-b border-dashed border-outline-variant pb-3">
              <div>
                <span className="font-label text-[12px] text-on-surface-variant block">Vehicle Plate</span>
                <span className="font-mono text-[18px] font-semibold text-on-surface tracking-wide">
                  {ticket.plateNo}
                </span>
              </div>
              <span className={`inline-flex items-center px-3 py-1 rounded-full font-label text-[12px] font-semibold ${statusBadge}`}>
                {ticket.status}
              </span>
            </div>

            <dl className="grid grid-cols-2 gap-y-2.5 gap-x-3 text-[13px]">
              <div>
                <dt className="text-on-surface-variant font-label text-[12px]">Offence</dt>
                <dd className="text-on-surface font-medium">{ticket.offenceTitle}</dd>
              </div>
              <div>
                <dt className="text-on-surface-variant font-label text-[12px]">Statutory Penalty</dt>
                <dd className="text-on-surface font-mono font-semibold tabular-nums">
                  GHS {ticket.penaltyGhs.toFixed(2)}
                </dd>
              </div>
              <div>
                <dt className="text-on-surface-variant font-label text-[12px]">Assembly &amp; Zone</dt>
                <dd className="text-on-surface">
                  {ticket.assemblyName} · {ticket.zone}
                </dd>
              </div>
              <div>
                <dt className="text-on-surface-variant font-label text-[12px]">Issuing Warden</dt>
                <dd className="text-on-surface">
                  {ticket.wardenName} ({ticket.wardenId})
                </dd>
              </div>
              <div>
                <dt className="text-on-surface-variant font-label text-[12px]">Issued Timestamp</dt>
                <dd className="text-on-surface font-mono text-[12px] tabular-nums">{ticket.createdAt}</dd>
              </div>
              <div>
                <dt className="text-on-surface-variant font-label text-[12px]">GPS Coordinates</dt>
                <dd className="text-primary font-mono text-[12px] tabular-nums">{ticket.gpsCoords}</dd>
              </div>
              {ticket.paymentChannel && (
                <div className="col-span-2 pt-1 border-t border-outline-variant">
                  <dt className="text-on-surface-variant font-label text-[12px]">Settlement Account</dt>
                  <dd className="text-secondary-accessible font-semibold">
                    {ticket.paymentChannel} · {CONSOLIDATED_BANK_ACCOUNT.accountNumber}{' '}
                    {ticket.paidAt ? `· Settled ${ticket.paidAt}` : ''}
                  </dd>
                </div>
              )}
              <div className="col-span-2 pt-1 border-t border-outline-variant">
                <dt className="text-on-surface-variant font-label text-[12px]">
                  Registered Owner SMS Alert
                </dt>
                <dd className="text-on-surface font-medium flex items-center justify-between gap-2 mt-0.5">
                  <span className="text-[12px]">
                    {ownerInfo.ownerName} · <span className="font-mono">{recipientPhone}</span>
                  </span>
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                      latestSms?.status === 'Queued (Offline)'
                        ? 'bg-warning-container text-on-warning-container'
                        : 'bg-success-container text-on-success-container'
                    }`}
                  >
                    {latestSms?.status ?? (ticket.smsSent ? 'Delivered' : 'Pending')}
                  </span>
                </dd>
              </div>
            </dl>
          </div>

          {/* Dual-Lens Body Camera Evidence Section */}
          {linkedBodyCam && (
            <div className="bg-surface rounded border border-outline-variant p-3.5 flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="font-label text-[12px] font-semibold text-on-surface block">
                    Body Camera Recording ({linkedBodyCam.id})
                  </span>
                  <span className="font-body text-[12px] text-on-surface-variant">
                    {linkedBodyCam.resolution} · {linkedBodyCam.clarityScore}% Sharpness · Incident &amp; Warden
                  </span>
                </div>
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                    linkedBodyCam.sentToOwner
                      ? 'bg-success-container text-on-success-container'
                      : 'bg-warning-container text-on-warning-container'
                  }`}
                >
                  {linkedBodyCam.sentToOwner ? 'Sent to Owner' : 'Not Sent Yet'}
                </span>
              </div>

              {expandVideo ? (
                <BodyCamDualPlayer mode="playback" compact recording={linkedBodyCam} />
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <div className="relative h-[88px] rounded overflow-hidden bg-on-surface">
                    <SafeImage
                      src={linkedBodyCam.incidentImage}
                      alt={`Incident feed for ${linkedBodyCam.plateNo}`}
                      fallbackText="INCIDENT"
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-on-surface/85 text-surface font-mono text-[10px]">
                      Incident
                    </span>
                  </div>
                  <div className="relative h-[88px] rounded overflow-hidden bg-on-surface">
                    <SafeImage
                      src={linkedBodyCam.wardenImage}
                      alt={`Warden feed for ${linkedBodyCam.wardenName}`}
                      fallbackText="WARDEN"
                      className="w-full h-full object-cover object-top"
                    />
                    <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-on-surface/85 text-surface font-mono text-[10px]">
                      Warden
                    </span>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setExpandVideo((v) => !v)}
                  className="min-h-[36px] px-3 py-1 rounded bg-surface-subtle text-primary font-label text-[12px] font-semibold hover:bg-primary-container"
                >
                  {expandVideo ? 'Compact View' : 'Play Dual Video'}
                </button>
                <button
                  type="button"
                  onClick={() => sendBodyCamToOwner(linkedBodyCam.id, recipientPhone)}
                  className="min-h-[36px] px-3 py-1 rounded bg-secondary-accessible text-on-secondary-accessible font-label text-[12px] font-semibold hover:opacity-95"
                >
                  {linkedBodyCam.sentToOwner ? 'Resend Clip to Owner' : 'Send Clip to Car Owner'}
                </button>
              </div>
            </div>
          )}

          {/* Payment settlement controls for unpaid tickets */}
          {ticket.status !== 'Paid' && (
            <div className="bg-surface rounded border border-outline-variant p-4 flex flex-col gap-3">
              <p className="font-headline text-[14px] font-bold text-on-surface">
                Direct Consolidated Bank Settlement (GHS {ticket.penaltyGhs.toFixed(2)})
              </p>
              <div className="bg-surface-canvas rounded border border-outline-variant p-3 flex flex-col gap-1">
                <span className="font-label text-[12px] font-semibold text-on-surface">
                  {CONSOLIDATED_BANK_ACCOUNT.accountName}
                </span>
                <span className="font-mono text-[12px] text-primary tabular-nums">
                  {CONSOLIDATED_BANK_ACCOUNT.bankName} · Acct {CONSOLIDATED_BANK_ACCOUNT.accountNumber}
                </span>
                <span className="font-body text-[12px] text-on-surface-variant">
                  Direct treasury credit · No third-party collection
                </span>
              </div>
              <button
                type="button"
                onClick={() => settleTicket(ticket.id, 'Main Consolidated Bank Account')}
                className="w-full min-h-[44px] px-4 py-2 rounded bg-secondary-accessible text-on-secondary-accessible font-label text-[14px] font-semibold inline-flex items-center justify-center gap-2 hover:opacity-95 transition-opacity"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  account_balance
                </span>
                <span>Settle to Consolidated Bank Account</span>
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => resendSmsAlert(ticket.id, recipientPhone)}
              className="min-h-[44px] px-3.5 py-2 rounded bg-surface-subtle text-primary font-label text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-primary-container transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                sms
              </span>
              <span>Resend SMS</span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="flex-1 min-h-[44px] px-4 py-2 rounded bg-surface text-primary border border-outline-variant font-label text-[14px] font-semibold inline-flex items-center justify-center gap-2 hover:bg-surface-subtle transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                print
              </span>
              <span>{printSuccess ? 'Sent to Thermal Printer' : 'Print Receipt'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-5 py-2 rounded bg-primary text-on-primary font-label text-[14px] font-semibold hover:opacity-95 transition-opacity"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
