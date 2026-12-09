import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { Menu, Mic } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HistoryView } from './components/HistoryView';
import { LiveStudioView } from './components/LiveStudioView';
import { MobileCompanionView } from './components/MobileCompanionView';
import { Sidebar, type ActiveNavTab } from './components/Sidebar';
import { TenantManagementView } from './components/TenantManagementView';
import {
  DEMO_USER,
  INITIAL_DEMO_MEETINGS,
  INITIAL_DEMO_MEMBERS,
  INITIAL_DEMO_TENANTS,
} from './data/demoData';
import { auth, googleAuthProvider } from './lib/firebase';
import {
  addTenantMember,
  createTenantWorkspace,
  deleteMeetingFromTenant,
  fetchTenantMeetings,
  fetchTenantMembers,
  removeTenantMember,
  saveMeetingToTenant,
  syncUserProfileAndWorkspaces,
  updateMeetingSummaryInTenant,
} from './services/firestoreTenantService';
import type {
  MeetingRecord,
  MeetingSource,
  MeetingSummary,
  TenantMember,
  TenantPlan,
  TenantWorkspace,
  TranscriptSegment,
} from './types/meeting';
import { generateSafeId, generateTenantSlug } from './utils/tenant';
import { sanitizeMeetingPayload } from './utils/transcript';

const DEMO_STORAGE_KEY = 'suaranote_web_demo_state_v1';

interface DemoPersistedState {
  tenants: TenantWorkspace[];
  membersByTenant: Record<string, TenantMember[]>;
  meetings: MeetingRecord[];
  activeTenantId: string;
}

function loadDemoState(): DemoPersistedState {
  try {
    const raw = window.localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DemoPersistedState;
      if (Array.isArray(parsed.tenants) && parsed.tenants.length > 0) {
        return parsed;
      }
    }
  } catch {
    // ignore storage read error
  }
  return {
    tenants: INITIAL_DEMO_TENANTS,
    membersByTenant: INITIAL_DEMO_MEMBERS,
    meetings: INITIAL_DEMO_MEETINGS,
    activeTenantId: INITIAL_DEMO_TENANTS[0].id,
  };
}

const TAB_TITLES: Record<ActiveNavTab, string> = {
  studio: 'Studio Transkripsi',
  history: 'Riwayat Rapat',
  tenants: 'Organisasi & Tim',
  mobile: 'Mobile React Native',
};

function SuaraNoteWorkspace() {
  const [activeTab, setActiveTab] = useState<ActiveNavTab>('studio');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Firebase Auth state
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Cloud Firestore multi-tenant state
  const [cloudTenants, setCloudTenants] = useState<TenantWorkspace[]>([]);
  const [cloudActiveTenantId, setCloudActiveTenantId] = useState<string>('');
  const [cloudMeetings, setCloudMeetings] = useState<MeetingRecord[]>([]);
  const [cloudMembers, setCloudMembers] = useState<TenantMember[]>([]);
  const [cloudDataLoading, setCloudDataLoading] = useState(false);

  // Local Demo multi-tenant state (used seamlessly before signing in with Google)
  const [demoState, setDemoState] = useState<DemoPersistedState>(() => loadDemoState());

  useEffect(() => {
    try {
      window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(demoState));
    } catch {
      // ignore storage quota errors
    }
  }, [demoState]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  // Load user's cloud workspaces when authenticated
  useEffect(() => {
    if (!authReady || !firebaseUser) {
      setCloudTenants([]);
      setCloudMeetings([]);
      setCloudMembers([]);
      return;
    }

    let cancelled = false;
    setCloudDataLoading(true);
    setAuthError(null);

    syncUserProfileAndWorkspaces(firebaseUser)
      .then((workspaces) => {
        if (cancelled) return;
        setCloudTenants(workspaces);
        setCloudActiveTenantId((prev) =>
          workspaces.some((w) => w.id === prev) ? prev : workspaces[0]?.id || ''
        );
      })
      .catch((err) => {
        if (cancelled) return;
        setAuthError(err instanceof Error ? err.message : 'Gagal memuat organisasi cloud.');
      })
      .finally(() => {
        if (!cancelled) setCloudDataLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, firebaseUser]);

  // Load tenant-isolated meetings & members whenever active cloud tenant changes
  const refreshCloudTenantData = useCallback(async (tenantId: string) => {
    if (!tenantId) return;
    setCloudDataLoading(true);
    try {
      const [meetings, members] = await Promise.all([
        fetchTenantMeetings(tenantId),
        fetchTenantMembers(tenantId),
      ]);
      setCloudMeetings(meetings);
      setCloudMembers(members);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Gagal memuat data organisasi.');
    } finally {
      setCloudDataLoading(false);
    }
  }, []);

  useEffect(() => {
    if (firebaseUser && cloudActiveTenantId) {
      void refreshCloudTenantData(cloudActiveTenantId);
    }
  }, [firebaseUser, cloudActiveTenantId, refreshCloudTenantData]);

  const isCloudMode = Boolean(firebaseUser && cloudTenants.length > 0);

  const tenants = isCloudMode ? cloudTenants : demoState.tenants;
  const activeTenant = useMemo(() => {
    const targetId = isCloudMode ? cloudActiveTenantId : demoState.activeTenantId;
    return tenants.find((t) => t.id === targetId) ?? tenants[0];
  }, [isCloudMode, cloudActiveTenantId, demoState.activeTenantId, tenants]);

  const activeMeetings = useMemo(() => {
    if (isCloudMode) return cloudMeetings;
    return demoState.meetings
      .filter((m) => m.tenantId === activeTenant.id)
      .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
  }, [isCloudMode, cloudMeetings, demoState.meetings, activeTenant.id]);

  const activeMembers = useMemo(() => {
    if (isCloudMode) return cloudMembers;
    return demoState.membersByTenant[activeTenant.id] ?? [];
  }, [isCloudMode, cloudMembers, demoState.membersByTenant, activeTenant.id]);

  const currentUserId = firebaseUser?.uid ?? DEMO_USER.uid;

  const handleSignIn = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Proses masuk Google dibatalkan atau gagal.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signOut(auth);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Gagal keluar akun.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSwitchTenant = (tenantId: string) => {
    if (isCloudMode) {
      setCloudActiveTenantId(tenantId);
    } else {
      setDemoState((prev) => ({ ...prev, activeTenantId: tenantId }));
    }
  };

  const handleCreateTenant = async (name: string, plan: TenantPlan) => {
    if (firebaseUser) {
      const created = await createTenantWorkspace(firebaseUser, name, plan);
      setCloudTenants((prev) => [created, ...prev]);
      setCloudActiveTenantId(created.id);
      return;
    }

    const id = generateSafeId('tenant');
    const slug = generateTenantSlug(name);
    const nowIso = new Date().toISOString();
    const newTenant: TenantWorkspace = {
      id,
      name,
      slug,
      plan,
      ownerId: DEMO_USER.uid,
      role: 'owner',
      createdAtIso: nowIso,
    };
    const ownerMember: TenantMember = {
      uid: DEMO_USER.uid,
      tenantId: id,
      displayName: DEMO_USER.displayName,
      role: 'owner',
      joinedAtIso: nowIso,
    };
    setDemoState((prev) => ({
      ...prev,
      tenants: [newTenant, ...prev.tenants],
      membersByTenant: {
        ...prev.membersByTenant,
        [id]: [ownerMember],
      },
      activeTenantId: id,
    }));
  };

  const handleAddMember = async (memberUid: string, displayName: string, role: 'admin' | 'member') => {
    if (isCloudMode) {
      const created = await addTenantMember(activeTenant, memberUid, displayName, role);
      setCloudMembers((prev) => [...prev.filter((m) => m.uid !== created.uid), created]);
      return;
    }

    const newMember: TenantMember = {
      uid: memberUid,
      tenantId: activeTenant.id,
      displayName,
      role,
      joinedAtIso: new Date().toISOString(),
    };
    setDemoState((prev) => ({
      ...prev,
      membersByTenant: {
        ...prev.membersByTenant,
        [activeTenant.id]: [
          ...(prev.membersByTenant[activeTenant.id] ?? []).filter((m) => m.uid !== memberUid),
          newMember,
        ],
      },
    }));
  };

  const handleRemoveMember = async (memberUid: string) => {
    if (isCloudMode) {
      await removeTenantMember(activeTenant.id, memberUid);
      setCloudMembers((prev) => prev.filter((m) => m.uid !== memberUid));
      return;
    }

    setDemoState((prev) => ({
      ...prev,
      membersByTenant: {
        ...prev.membersByTenant,
        [activeTenant.id]: (prev.membersByTenant[activeTenant.id] ?? []).filter(
          (m) => m.uid !== memberUid
        ),
      },
    }));
  };

  const handleSaveMeeting = async (payload: {
    title: string;
    source: MeetingSource;
    language: string;
    durationSec: number;
    segments: TranscriptSegment[];
    tags: string[];
    summary?: MeetingSummary;
  }) => {
    if (isCloudMode && firebaseUser) {
      const created = await saveMeetingToTenant(activeTenant.id, firebaseUser, payload);
      setCloudMeetings((prev) => [created, ...prev]);
      return;
    }

    const sanitized = sanitizeMeetingPayload({
      title: payload.title,
      segments: payload.segments,
      tags: payload.tags,
      summary: payload.summary,
    });
    const nowIso = new Date().toISOString();
    const record: MeetingRecord = {
      id: generateSafeId('meet'),
      tenantId: activeTenant.id,
      authorId: DEMO_USER.uid,
      authorName: DEMO_USER.displayName,
      title: sanitized.title,
      source: payload.source,
      language: payload.language,
      status: sanitized.summary ? 'completed' : 'draft',
      durationSec: payload.durationSec,
      wordCount: sanitized.wordCount,
      transcriptText: sanitized.transcriptText,
      segments: sanitized.segments,
      summary: sanitized.summary,
      tags: sanitized.tags,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };
    setDemoState((prev) => ({
      ...prev,
      meetings: [record, ...prev.meetings],
    }));
  };

  const handleUpdateMeetingSummary = async (meetingId: string, summary: MeetingSummary) => {
    if (isCloudMode) {
      await updateMeetingSummaryInTenant(activeTenant.id, meetingId, summary);
      setCloudMeetings((prev) =>
        prev.map((m) => (m.id === meetingId ? { ...m, summary, status: 'completed' } : m))
      );
      return;
    }

    setDemoState((prev) => ({
      ...prev,
      meetings: prev.meetings.map((m) =>
        m.id === meetingId
          ? { ...m, summary, status: 'completed', updatedAtIso: new Date().toISOString() }
          : m
      ),
    }));
  };

  const handleDeleteMeeting = async (meetingId: string) => {
    if (isCloudMode) {
      await deleteMeetingFromTenant(activeTenant.id, meetingId);
      setCloudMeetings((prev) => prev.filter((m) => m.id !== meetingId));
      return;
    }

    setDemoState((prev) => ({
      ...prev,
      meetings: prev.meetings.filter((m) => m.id !== meetingId),
    }));
  };

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] text-[#0F172A]">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        tenants={tenants}
        activeTenant={activeTenant}
        onSwitchTenant={handleSwitchTenant}
        onOpenCreateTenant={() => setActiveTab('tenants')}
        user={{
          isAuthenticated: Boolean(firebaseUser),
          displayName: firebaseUser?.displayName || DEMO_USER.displayName,
          email: firebaseUser?.email || DEMO_USER.email,
          photoURL: firebaseUser?.photoURL,
        }}
        authLoading={authLoading}
        onSignIn={() => void handleSignIn()}
        onSignOut={() => void handleSignOut()}
        meetingCount={activeMeetings.length}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Workspace Header (SaaS Breadcrumb + Single Primary CTA) */}
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu navigasi"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg focus-visible:outline-2 focus-visible:outline-[#0F766E]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-slate-500 truncate max-w-[180px] md:max-w-[240px]">
                {activeTenant.name}
              </span>
              <span className="hidden sm:inline text-slate-300" aria-hidden="true">
                /
              </span>
              <h1 className="font-semibold text-slate-900 truncate">{TAB_TITLES[activeTab]}</h1>
            </nav>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {activeTab !== 'studio' && (
              <button
                type="button"
                onClick={() => setActiveTab('studio')}
                className="inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 text-xs font-medium text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Mic className="w-3.5 h-3.5" />
                <span className="sm:hidden">Rekam</span>
                <span className="hidden sm:inline">Rekam Rapat Baru</span>
              </button>
            )}
          </div>
        </header>

        {/* Main Content Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1280px] w-full mx-auto space-y-6">
          {authError && (
            <div role="alert" className="px-4 py-3 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg">
              {authError}
            </div>
          )}

          {activeTab === 'studio' && (
            <LiveStudioView
              tenantName={activeTenant.name}
              isCloudMode={isCloudMode}
              onSaveMeeting={handleSaveMeeting}
              onOpenHistory={() => setActiveTab('history')}
            />
          )}

          {activeTab === 'history' && (
            <HistoryView
              tenantName={activeTenant.name}
              currentUserId={currentUserId}
              currentRole={activeTenant.role}
              meetings={activeMeetings}
              loading={isCloudMode && cloudDataLoading}
              onUpdateMeetingSummary={handleUpdateMeetingSummary}
              onDeleteMeeting={handleDeleteMeeting}
              onStartNewRecording={() => setActiveTab('studio')}
            />
          )}

          {activeTab === 'tenants' && (
            <TenantManagementView
              tenants={tenants}
              activeTenant={activeTenant}
              members={activeMembers}
              currentUserId={currentUserId}
              isCloudMode={isCloudMode}
              onSwitchTenant={handleSwitchTenant}
              onCreateTenant={handleCreateTenant}
              onAddMember={handleAddMember}
              onRemoveMember={handleRemoveMember}
            />
          )}

          {activeTab === 'mobile' && <MobileCompanionView />}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <SuaraNoteWorkspace />
    </ErrorBoundary>
  );
}
