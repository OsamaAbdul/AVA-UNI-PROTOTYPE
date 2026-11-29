import React, { useState, useEffect, useCallback } from 'react';
import { Building2, LayoutDashboard, FileText, QrCode, RotateCcw } from 'lucide-react';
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

  const openVerifier = (code = '') => { setVerifierCode(code); setVerifierOpen(true); };

  const isBursary = activeUser && (activeUser.role === 'Bursar' || activeUser.role === 'Admin');

  // Persona labels
  const personaLabel = (u: User) => {
    if (u.role === 'Student') return `Student — ${u.fullName.split(' ')[0]}`;
    if (u.id === 'usr_par_okafor') return 'Parent — Dr. Okafor (2 wards)';
    if (u.id === 'usr_par_sponsor') return 'Sponsor — STEM Foundation';
    if (u.role === 'Bursar') return 'Bursar';
    return 'Admin — ICT';
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-neutral-950">

      {/* ── Persona Switcher ── */}
      <div className="border-b border-neutral-200 bg-neutral-50">
        <div className="mx-auto max-w-6xl px-4 py-2 flex flex-wrap items-center gap-2">
          <span className="text-xs text-neutral-400 mr-1">View as:</span>
          {users.map(u => {
            const active = u.id === activeUserId && mainMode === 'PORTAL';
            return (
              <button
                key={u.id}
                onClick={() => { setActiveUserId(u.id); setMainMode('PORTAL'); }}
                className={`rounded-md px-3 py-1 text-xs font-medium transition cursor-pointer border ${
                  active
                    ? 'bg-black text-white border-black'
                    : 'bg-white text-neutral-600 border-neutral-200 hover:border-neutral-400'
                }`}
              >
                {personaLabel(u)}
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Header ── */}
      <header className="border-b border-neutral-200 bg-white sticky top-0 z-30">
        <div className="mx-auto max-w-6xl px-4 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-black text-white">
              <Building2 className="h-4 w-4" />
            </div>
            <div>
              <p className="font-serif-display text-sm font-bold leading-tight">Ave Maria University</p>
              <p className="text-xs text-neutral-400">Tuition &amp; E-Payment Portal</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Mode toggle */}
            <div className="flex rounded-lg border border-neutral-200 overflow-hidden">
              <button
                onClick={() => setMainMode('PORTAL')}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                  mainMode === 'PORTAL' ? 'bg-black text-white' : 'bg-white text-neutral-600 hover:bg-neutral-50'
                }`}
              >
                <LayoutDashboard className="h-3.5 w-3.5" /> Portal
              </button>
              <button
                onClick={() => setMainMode('ARCHITECTURE')}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium transition cursor-pointer border-l border-neutral-200 ${
                  mainMode === 'ARCHITECTURE' ? 'bg-black text-white' : 'bg-white text-neutral-600 hover:bg-neutral-50'
                }`}
              >
                <FileText className="h-3.5 w-3.5" /> Proposal
              </button>
            </div>

            <button
              onClick={() => openVerifier()}
              className="flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-medium text-neutral-700 hover:border-neutral-400 transition cursor-pointer"
            >
              <QrCode className="h-3.5 w-3.5" /> Verify
            </button>

            <button
              onClick={resetDemo}
              title="Reset demo data"
              className="flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs text-neutral-500 hover:border-neutral-400 transition cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* ── Toast ── */}
      {toast && (
        <div className="mx-auto max-w-6xl w-full px-4 pt-3">
          <div className="rounded-lg border border-neutral-200 bg-neutral-50 px-4 py-2.5 text-xs text-neutral-700">
            {toast}
          </div>
        </div>
      )}

      {/* ── Main ── */}
      <main className="mx-auto max-w-6xl w-full flex-1 px-4 py-6">
        {mainMode === 'ARCHITECTURE' ? (
          <ProposalArchitectureView />
        ) : loading && !activeUser ? (
          <div className="py-20 text-center text-sm text-neutral-400">Loading…</div>
        ) : isBursary ? (
          <BursaryCommandCenter
            user={activeUser!}
            refreshSignal={refreshSignal}
            onOpenReceipt={setSelectedReceipt}
            onOpenVerifier={openVerifier}
            onGlobalRefresh={refresh}
          />
        ) : activeUser ? (
          <StudentParentPortal
            user={activeUser}
            guardianLinks={guardianLinks}
            summaries={summaries}
            onRefresh={refresh}
            onOpenReceipt={setSelectedReceipt}
            onOpenVerifier={openVerifier}
          />
        ) : null}
      </main>

      {/* ── Footer ── */}
      <footer className="border-t border-neutral-200 py-4">
        <p className="text-center text-xs text-neutral-400">
          Ave Maria University · Tuition Transparency &amp; E-Payment Portal · CBN Licensed · TLS 1.3 Encrypted
        </p>
      </footer>

      {selectedReceipt && (
        <ReceiptModal
          receipt={selectedReceipt}
          onClose={() => setSelectedReceipt(null)}
          onOpenVerifier={code => { setSelectedReceipt(null); openVerifier(code); }}
        />
      )}
      {verifierOpen && (
        <ReceiptVerifierModal initialCode={verifierCode} onClose={() => setVerifierOpen(false)} />
      )}
    </div>
  );
}

export default App;
