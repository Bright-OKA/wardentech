/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { WardenProvider, useWarden } from './context/WardenContext';
import { WebAdminConsole } from './components/admin/WebAdminConsole';
import { MobilePosTerminal } from './components/pos/MobilePosTerminal';
import { TicketReceiptModal } from './components/TicketReceiptModal';
import { AlwaysOnBodyCamMonitor } from './components/AlwaysOnBodyCamMonitor';
import { Ticket } from './data/wardenData';

function WardenAppShell() {
  const {
    workspaceMode,
    setWorkspaceMode,
    setAdminTab,
    setPosAuthScreen,
    toastMessage,
    resetDemoData,
    tickets,
  } = useWarden();
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);

  // Always derive fresh ticket from state so settling updates modal immediately
  const activeTicket: Ticket | null =
    selectedTicketId ? tickets.find((t) => t.id === selectedTicketId) ?? null : null;

  return (
    <div className="min-h-screen bg-surface-canvas text-on-surface font-body">
      {/* Slim Workspace Mode Bar when in Mobile POS or Split Sync mode */}
      {workspaceMode !== 'admin' && (
        <div className="bg-on-surface text-surface px-4 py-2 flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant/20">
          <div className="flex items-center gap-2.5">
            <span className="material-symbols-outlined text-[18px] text-secondary" aria-hidden="true">
              local_police
            </span>
            <span className="font-headline text-[14px] font-bold tracking-tight">
              Warden Tech
            </span>
            <span className="text-[12px] text-surface/70 hidden sm:inline">
              · {workspaceMode === 'pos' ? 'Mobile POS Field Terminal' : 'Live Sync Split View'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded bg-white/10 p-0.5">
              <button
                type="button"
                onClick={() => setWorkspaceMode('admin')}
                className="px-3 py-1 rounded font-label text-[12px] font-semibold text-surface/85 hover:text-surface whitespace-nowrap"
              >
                Web Admin
              </button>
              <button
                type="button"
                onClick={() => setWorkspaceMode('pos')}
                className={`px-3 py-1 rounded font-label text-[12px] font-semibold whitespace-nowrap ${
                  workspaceMode === 'pos' ? 'bg-primary text-on-primary' : 'text-surface/85 hover:text-surface'
                }`}
              >
                Mobile POS
              </button>
              <button
                type="button"
                onClick={() => setWorkspaceMode('split')}
                className={`hidden xl:inline-block px-3 py-1 rounded font-label text-[12px] font-semibold whitespace-nowrap ${
                  workspaceMode === 'split' ? 'bg-secondary-accessible text-on-secondary-accessible' : 'text-surface/85 hover:text-surface'
                }`}
              >
                Split Sync
              </button>
            </div>
            <button
              type="button"
              onClick={() => setPosAuthScreen('signin')}
              className="px-2.5 py-1 rounded bg-white/10 font-label text-[12px] font-semibold text-surface hover:bg-white/20 whitespace-nowrap inline-flex items-center gap-1"
            >
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                fingerprint
              </span>
              <span>Officer Sign-In</span>
            </button>
            <button
              type="button"
              onClick={resetDemoData}
              className="px-2.5 py-1 rounded border border-white/20 font-label text-[12px] text-surface/85 hover:bg-white/10 whitespace-nowrap"
            >
              Reset
            </button>
          </div>
        </div>
      )}

      {/* Active Workspace Viewport */}
      {workspaceMode === 'admin' && (
        <WebAdminConsole onSelectTicket={(t) => setSelectedTicketId(t.id)} />
      )}

      {workspaceMode === 'pos' && (
        <div className="py-0 sm:py-5 flex justify-center">
          <MobilePosTerminal onSelectTicket={(t) => setSelectedTicketId(t.id)} />
        </div>
      )}

      {workspaceMode === 'split' && (
        <div className="grid grid-cols-1 xl:grid-cols-[446px_minmax(0,1fr)] gap-0 min-h-[calc(100vh-45px)]">
          <div className="bg-surface-canvas border-r border-outline-variant p-3 flex items-start justify-center">
            <MobilePosTerminal
              embeddedInSplit
              onSelectTicket={(t) => setSelectedTicketId(t.id)}
            />
          </div>
          <div className="min-w-0">
            <WebAdminConsole compactMode onSelectTicket={(t) => setSelectedTicketId(t.id)} />
          </div>
        </div>
      )}

      {/* Always-On Dual Body Camera Live Monitor (Admin View — POS & Split embed their own persistent strip) */}
      {workspaceMode === 'admin' && (
        <AlwaysOnBodyCamMonitor
          variant="dock"
          onOpenFull={() => setAdminTab('bodycam')}
        />
      )}

      {/* Ticket Detail & Thermal Receipt Modal */}
      <TicketReceiptModal
        ticket={activeTicket}
        onClose={() => setSelectedTicketId(null)}
      />

      {/* Toast Notification (positioned near top-right so it never covers persistent BodyCam dock) */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed top-20 right-4 sm:right-6 z-50 px-4 py-3 rounded-md shadow-lg border font-label text-[13px] font-semibold flex items-center gap-2 max-w-[360px] ${
            toastMessage.tone === 'success'
              ? 'bg-secondary-accessible text-on-secondary-accessible border-secondary'
              : toastMessage.tone === 'warning'
              ? 'bg-warning text-on-warning border-warning'
              : toastMessage.tone === 'error'
              ? 'bg-error text-on-error border-error'
              : 'bg-on-surface text-surface border-outline'
          }`}
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            {toastMessage.tone === 'success'
              ? 'check_circle'
              : toastMessage.tone === 'warning'
              ? 'warning'
              : toastMessage.tone === 'error'
              ? 'error'
              : 'info'}
          </span>
          <span>{toastMessage.text}</span>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <WardenProvider>
      <WardenAppShell />
    </WardenProvider>
  );
}
