import React, { useState, useEffect, useCallback } from 'react';
import { Building2, LayoutDashboard, FileText, QrCode, RotateCcw, ShieldCheck } from 'lucide-react';
import type { GuardianLink, Receipt, StudentFinancialSummary, User } from '../shared/types';
import { StudentParentPortal } from './components/StudentParentPortal';
import { BursaryCommandCenter } from './components/BursaryCommandCenter';
import { ProposalArchitectureView } from './components/ProposalArchitectureView';
import { ReceiptModal } from './components/ReceiptModal';
import { ReceiptVerifierModal } from './components/ReceiptVerifierModal';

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
  const [verifierCode, setVerifierCode] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    const res = await fetch('/api/users');
    const json = await res.json();
    setUsers(json.users ?? []);
  }, []);

  const loadPortal = useCallback(async (uid: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/portal/user/${uid}`);
      const json = await res.json();
      setActiveUser(json.user ?? null);
      setGuardianLinks(json.guardianLinks ?? []);
      setSummaries(json.summaries ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadUsers(); }, [loadUsers]);
  useEffect(() => { if (activeUserId) loadPortal(activeUserId); }, [activeUserId, loadPortal]);

  const refresh = useCallback(async () => {
    await loadPortal(activeUserId);
    setRefreshSignal(s => s + 1);
  }, [activeUserId, loadPortal]);

  const resetDemo = async () => {
    await fetch('/api/demo/reset', { method: 'POST' });
    await refresh();
    setToast('Demo reset to clean baseline.');
    setTimeout(() => setToast(null), 3000);
  };

  const openReceipt = (receipt: Receipt, printOnOpen = false) => {
    setReceiptAutoPrint(printOnOpen);
    setSelectedReceipt(receipt);
  };

  const closeReceipt = () => {
    setSelectedReceipt(null);
    setReceiptAutoPrint(false);
  };

  const openVerifier = (code = '') => { setVerifierCode(code); setVerifierOpen(true); };

  const isBursary = activeUser && (activeUser.role === 'Bursar' || activeUser.role === 'Admin');

  const personaLabel = (u: User) => {
    if (u.role === 'Student') return `Student — ${u.fullName.split(' ')[0]}`;
    if (u.id === 'usr_par_okafor') return 'Parent — Dr. Okafor';
    if (u.id === 'usr_par_sponsor') return 'Sponsor — STEM Foundation';
    if (u.role === 'Bursar') return 'Bursar';
    return 'Admin — ICT';
  };

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <div className="h-1 w-full bg-gradient-to-r from-navy-950 via-navy-700 to-gold-400" />

      {/* Persona switcher */}
      <div className="border-b border-navy-100 bg-navy-50/80">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-2 px-4 py-2.5">
          <span className="mr-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-navy-700/70">
            View as
          </span>
          {users.map(u => {
            const active = u.id === activeUserId && mainMode === 'PORTAL';
            return (
              <button
                key={u.id}
                onClick={() => { setActiveUserId(u.id); setMainMode('PORTAL'); }}
                className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? 'bg-navy-900 text-white shadow-sm shadow-navy-950/20'
                    : 'border border-navy-100 bg-white text-navy-800 hover:border-navy-300 hover:bg-navy-50'
                }`}
              >
                {personaLabel(u)}
              </button>
            );
          })}
        </div>
      </div>

      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-navy-950 text-white shadow-md shadow-navy-950/20">
              <Building2 className="h-4 w-4" />
              <span className="absolute -bottom-1 left-2 right-2 h-0.5 rounded-full bg-gold-400" />
            </div>
            <div className="min-w-0">
              <p className="font-serif-display truncate text-[15px] font-bold leading-tight text-navy-950 sm:text-base">
                Ave Maria University
              </p>
              <p className="truncate text-[11px] text-slate-500">Tuition &amp; E-Payment Portal</p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <div className="hidden rounded-xl border border-slate-200 bg-white p-1 sm:flex">
              <button
                onClick={() => setMainMode('PORTAL')}
                className={`flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  mainMode === 'PORTAL'
                    ? 'bg-navy-900 text-white'
                    : 'text-slate-600 hover:bg-navy-50 hover:text-navy-900'
                }`}
              >
                <LayoutDashboard className="h-3.5 w-3.5" /> Portal
              </button>
              <button
                onClick={() => setMainMode('ARCHITECTURE')}
                className={`flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  mainMode === 'ARCHITECTURE'
                    ? 'bg-navy-900 text-white'
                    : 'text-slate-600 hover:bg-navy-50 hover:text-navy-900'
                }`}
              >
                <FileText className="h-3.5 w-3.5" /> Proposal
              </button>
            </div>

            <button
              onClick={() => openVerifier()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-navy-900 transition hover:border-navy-300 hover:bg-navy-50"
            >
              <QrCode className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Verify</span>
            </button>

            <button
              onClick={resetDemo}
              title="Reset demo data"
              aria-label="Reset demo data"
              className="inline-flex cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white p-2 text-slate-500 transition hover:border-navy-300 hover:bg-navy-50 hover:text-navy-900"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Small-screen mode toggle */}
        <div className="flex gap-1 border-t border-slate-100 px-4 py-2 sm:hidden">
          <button
            onClick={() => setMainMode('PORTAL')}
            className={`flex-1 cursor-pointer rounded-lg py-1.5 text-xs font-semibold transition ${
              mainMode === 'PORTAL' ? 'bg-navy-900 text-white' : 'bg-navy-50 text-navy-800'
            }`}
          >
            Portal
          </button>
          <button
            onClick={() => setMainMode('ARCHITECTURE')}
            className={`flex-1 cursor-pointer rounded-lg py-1.5 text-xs font-semibold transition ${
              mainMode === 'ARCHITECTURE' ? 'bg-navy-900 text-white' : 'bg-navy-50 text-navy-800'
            }`}
          >
            Proposal
          </button>
        </div>
      </header>

      {toast && (
        <div className="mx-auto w-full max-w-6xl px-4 pt-4">
          <div className="flex items-center gap-2 rounded-xl border border-gold-400/60 bg-gold-100 px-4 py-3 text-sm font-medium text-navy-950">
            <ShieldCheck className="h-4 w-4 shrink-0 text-gold-600" />
            {toast}
          </div>
        </div>
      )}

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:py-8">
        {mainMode === 'ARCHITECTURE' ? (
          <ProposalArchitectureView />
        ) : loading && !activeUser ? (
          <div className="panel py-20 text-center text-sm text-slate-500">Loading your portal…</div>
        ) : isBursary ? (
          <BursaryCommandCenter
            user={activeUser!}
            refreshSignal={refreshSignal}
            onOpenReceipt={openReceipt}
            onOpenVerifier={openVerifier}
            onGlobalRefresh={refresh}
          />
        ) : activeUser ? (
          <StudentParentPortal
            user={activeUser}
            guardianLinks={guardianLinks}
            summaries={summaries}
            onRefresh={refresh}
            onOpenReceipt={openReceipt}
            onOpenVerifier={openVerifier}
          />
        ) : null}
      </main>

      <footer className="border-t border-navy-100 bg-white/60">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-5 text-[11px] text-slate-500">
          <p>© 2026 Ave Maria University · Bursary Department</p>
          <p className="flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-navy-700" />
            Demo portal · Mock payments · No real money moves
          </p>
        </div>
      </footer>

      {selectedReceipt && (
        <ReceiptModal
          receipt={selectedReceipt}
          autoPrint={receiptAutoPrint}
          onClose={closeReceipt}
          onOpenVerifier={code => { closeReceipt(); openVerifier(code); }}
        />
      )}
      {verifierOpen && (
        <ReceiptVerifierModal initialCode={verifierCode} onClose={() => setVerifierOpen(false)} />
      )}
    </div>
  );
}

export default App;
