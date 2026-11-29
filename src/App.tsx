import React, { useState, useEffect, useCallback } from 'react';
import {
  Building2,
  Compass,
  LayoutDashboard,
  QrCode,
  RotateCcw,
} from 'lucide-react';
import type {
  GuardianLink,
  Receipt,
  StudentFinancialSummary,
  User,
} from '../shared/types';
import { StudentParentPortal } from './components/StudentParentPortal';
import { BursaryCommandCenter } from './components/BursaryCommandCenter';
import { ProposalArchitectureView } from './components/ProposalArchitectureView';
import { ReceiptModal } from './components/ReceiptModal';
import { ReceiptVerifierModal } from './components/ReceiptVerifierModal';

function personaLabel(user: User): string {
  if (user.role === 'Bursar' || user.role === 'Admin') return user.role;
  if (user.role === 'Student') return `Student — ${user.fullName.split(' ')[0]}`;
  return user.id === 'usr_par_okafor'
    ? 'Parent — Emeka Okafor'
    : 'Parent — STEM Foundation';
}

export function App() {
  const [users, setUsers] = useState<User[]>([]);
  const [activeUserId, setActiveUserId] = useState<string>('usr_par_okafor');
  const [activeUser, setActiveUser] = useState<User | null>(null);
  const [guardianLinks, setGuardianLinks] = useState<GuardianLink[]>([]);
  const [summaries, setSummaries] = useState<StudentFinancialSummary[]>([]);
  const [mainMode, setMainMode] = useState<'PORTAL' | 'ARCHITECTURE'>('PORTAL');
  const [refreshSignal, setRefreshSignal] = useState(0);
  const [loading, setLoading] = useState(true);

  const [selectedReceipt, setSelectedReceipt] = useState<Receipt | null>(null);
  const [receiptAutoPrint, setReceiptAutoPrint] = useState(false);
  const [verifierOpen, setVerifierOpen] = useState(false);
  const [verifierInitialCode, setVerifierInitialCode] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    const res = await fetch('/api/users');
    const json = await res.json();
    setUsers(json.users ?? []);
  }, []);

  const loadActivePortal = useCallback(async (userId: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/portal/user/${encodeURIComponent(userId)}`);
      const json = await res.json();
      setActiveUser(json.user ?? null);
      setGuardianLinks(json.guardianLinks ?? []);
      setSummaries(json.summaries ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  useEffect(() => {
    if (activeUserId) {
      loadActivePortal(activeUserId);
    }
  }, [activeUserId, loadActivePortal]);

  const handleRefreshAll = useCallback(async () => {
    await loadActivePortal(activeUserId);
    setRefreshSignal((s) => s + 1);
  }, [activeUserId, loadActivePortal]);

  const handleResetDemo = async () => {
    await fetch('/api/demo/reset', { method: 'POST' });
    await handleRefreshAll();
    setToast('Demo data has been reset.');
    setTimeout(() => setToast(null), 3500);
  };

  const openReceipt = useCallback((receipt: Receipt, printOnOpen = false) => {
    setSelectedReceipt(receipt);
    setReceiptAutoPrint(printOnOpen);
  }, []);

  const openVerifier = (code?: string) => {
    setVerifierInitialCode(code ?? '');
    setVerifierOpen(true);
  };

  return (
    <div className="app-shell flex min-h-screen flex-col bg-white text-black">
      {/* Demo persona switcher */}
      <div className="border-b border-black/10 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col items-stretch gap-2 px-4 py-2 sm:flex-row sm:items-center sm:gap-3 sm:px-6">
          <label htmlFor="persona" className="text-xs text-black/55">
            Preview as
          </label>
          <select
            id="persona"
            value={activeUserId}
            onChange={(e) => {
              setActiveUserId(e.target.value);
              setMainMode('PORTAL');
            }}
            className="w-full rounded-lg border border-black/20 bg-white px-2.5 py-1.5 pr-8 text-xs font-medium outline-none focus:border-black sm:w-auto"
          >
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {personaLabel(u)}
              </option>
            ))}
          </select>
          <span className="hidden text-xs text-black/40 sm:inline">
            Use the reset button to start over.
          </span>
        </div>
      </div>

      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-black/10 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-black text-white">
              <Building2 className="h-4 w-4" />
            </div>
            <div>
              <p className="text-sm font-bold">Ave Maria University</p>
              <p className="text-xs text-black/55">Tuition payments</p>
            </div>
          </div>

          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
            <div className="flex w-full rounded-xl border border-black/15 p-0.5 sm:w-auto">
              <button
                type="button"
                onClick={() => setMainMode('PORTAL')}
                className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition cursor-pointer sm:flex-none ${
                  mainMode === 'PORTAL'
                    ? 'bg-black text-white'
                    : 'text-black/55 hover:text-black'
                }`}
              >
                <LayoutDashboard className="h-3.5 w-3.5" />
                Portal
              </button>
              <button
                type="button"
                onClick={() => setMainMode('ARCHITECTURE')}
                className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition cursor-pointer sm:flex-none ${
                  mainMode === 'ARCHITECTURE'
                    ? 'bg-black text-white'
                    : 'text-black/55 hover:text-black'
                }`}
              >
                <Compass className="h-3.5 w-3.5" />
                How it works
              </button>
            </div>

            <button
              type="button"
              onClick={() => openVerifier()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-black/20 px-3 py-2 text-xs font-medium transition hover:bg-black/5 cursor-pointer"
            >
              <QrCode className="h-3.5 w-3.5" />
              Verify receipt
            </button>

            <button
              type="button"
              onClick={handleResetDemo}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs text-black/55 transition hover:text-black cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          </div>
        </div>
      </header>

      {toast && (
        <div className="mx-auto w-full max-w-6xl px-4 pt-4 sm:px-6">
          <div className="rounded-xl bg-black px-4 py-3 text-sm text-white">{toast}</div>
        </div>
      )}

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-4 sm:px-6 sm:py-6">
        {mainMode === 'ARCHITECTURE' ? (
          <ProposalArchitectureView />
        ) : loading && !activeUser ? (
          <div className="rounded-2xl border border-black/15 bg-white p-8 text-center text-sm text-black/55 sm:p-12">
            Loading portal...
          </div>
        ) : activeUser && (activeUser.role === 'Bursar' || activeUser.role === 'Admin') ? (
          <BursaryCommandCenter
            user={activeUser}
            refreshSignal={refreshSignal}
            onOpenReceipt={openReceipt}
            onOpenVerifier={openVerifier}
            onGlobalRefresh={handleRefreshAll}
          />
        ) : activeUser ? (
          <StudentParentPortal
            user={activeUser}
            guardianLinks={guardianLinks}
            summaries={summaries}
            onRefresh={handleRefreshAll}
            onOpenReceipt={openReceipt}
            onOpenVerifier={openVerifier}
          />
        ) : null}
      </main>

      <footer className="border-t border-black/10 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-5 text-xs text-black/45 sm:px-6">
          © 2026 Ave Maria University
        </div>
      </footer>

      {selectedReceipt && (
        <ReceiptModal
          receipt={selectedReceipt}
          autoPrint={receiptAutoPrint}
          onClose={() => {
            setSelectedReceipt(null);
            setReceiptAutoPrint(false);
          }}
          onOpenVerifier={(code) => {
            setSelectedReceipt(null);
            setReceiptAutoPrint(false);
            openVerifier(code);
          }}
        />
      )}

      {verifierOpen && (
        <ReceiptVerifierModal
          initialCode={verifierInitialCode}
          onClose={() => setVerifierOpen(false)}
        />
      )}
    </div>
  );
}

export default App;
