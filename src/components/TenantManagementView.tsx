import React, { useState } from 'react';
import { Building2, Plus, ShieldCheck, Trash2, UserPlus } from 'lucide-react';
import type { TenantMember, TenantPlan, TenantWorkspace } from '../types/meeting';
import { canManageMembers, generateTenantSlug } from '../utils/tenant';

interface TenantManagementViewProps {
  tenants: TenantWorkspace[];
  activeTenant: TenantWorkspace;
  members: TenantMember[];
  currentUserId: string;
  isCloudMode: boolean;
  onSwitchTenant: (tenantId: string) => void;
  onCreateTenant: (name: string, plan: TenantPlan) => Promise<void>;
  onAddMember: (memberUid: string, displayName: string, role: 'admin' | 'member') => Promise<void>;
  onRemoveMember: (memberUid: string) => Promise<void>;
}

const PLAN_LABELS: Record<TenantPlan, string> = {
  starter: 'Starter',
  team: 'Team',
  enterprise: 'Enterprise',
};

export function TenantManagementView({
  tenants,
  activeTenant,
  members,
  currentUserId,
  isCloudMode,
  onSwitchTenant,
  onCreateTenant,
  onAddMember,
  onRemoveMember,
}: TenantManagementViewProps) {
  const [newOrgName, setNewOrgName] = useState('');
  const [newOrgPlan, setNewOrgPlan] = useState<TenantPlan>('team');
  const [creatingOrg, setCreatingOrg] = useState(false);

  const [memberUid, setMemberUid] = useState('');
  const [memberName, setMemberName] = useState('');
  const [memberRole, setMemberRole] = useState<'admin' | 'member'>('member');
  const [addingMember, setAddingMember] = useState(false);

  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canManage = canManageMembers(activeTenant.role);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    if (newOrgName.trim().length < 2) {
      setError('Nama organisasi minimal 2 karakter.');
      return;
    }
    setCreatingOrg(true);
    try {
      await onCreateTenant(newOrgName.trim(), newOrgPlan);
      setFeedback(`Organisasi "${newOrgName.trim()}" berhasil dibuat dan diaktifkan.`);
      setNewOrgName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat organisasi baru.');
    } finally {
      setCreatingOrg(false);
    }
  };

  const handleAddMemberSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    if (!memberUid.trim() || !memberName.trim()) {
      setError('UID pengguna dan nama lengkap anggota wajib diisi.');
      return;
    }
    setAddingMember(true);
    try {
      await onAddMember(memberUid.trim(), memberName.trim(), memberRole);
      setFeedback(`Anggota "${memberName.trim()}" ditambahkan ke ${activeTenant.name}.`);
      setMemberUid('');
      setMemberName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menambahkan anggota.');
    } finally {
      setAddingMember(false);
    }
  };

  return (
    <div className="space-y-6">
      {error && (
        <div role="alert" className="px-4 py-3 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg">
          {error}
        </div>
      )}
      {feedback && !error && (
        <div role="status" className="px-4 py-3 text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg">
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Workspace Directory + Create Tenant Form */}
        <section className="xl:col-span-5 space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900">Daftar Organisasi (Tenant)</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Setiap organisasi memiliki isolasi riwayat rapat dan daftar anggota terpisah.
              </p>
            </div>
            <div className="divide-y divide-slate-200">
              {tenants.map((tenant) => {
                const isActive = tenant.id === activeTenant.id;
                return (
                  <div
                    key={tenant.id}
                    className={`px-5 py-4 flex items-center justify-between gap-3 ${
                      isActive ? 'bg-[#0F766E]/6' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">{tenant.name}</p>
                      <p className="text-xs text-slate-500 mt-0.5 font-mono truncate">
                        {tenant.slug} · {PLAN_LABELS[tenant.plan]} · {tenant.role}
                      </p>
                    </div>
                    {isActive ? (
                      <span className="text-xs font-semibold text-[#0F766E] whitespace-nowrap shrink-0">
                        Aktif
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onSwitchTenant(tenant.id)}
                        className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap shrink-0"
                      >
                        Beralih
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <form
            onSubmit={handleCreateSubmit}
            className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
          >
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#0F766E]" />
              <h3 className="text-sm font-semibold text-slate-900">Buat Organisasi Baru</h3>
            </div>

            <div>
              <label htmlFor="new-org-name" className="block text-xs font-medium text-slate-600 mb-1.5">
                Nama Organisasi / Perusahaan
              </label>
              <input
                id="new-org-name"
                type="text"
                value={newOrgName}
                onChange={(e) => setNewOrgName(e.target.value)}
                maxLength={80}
                placeholder="Contoh: Divisi Produk Nusantara"
                className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:bg-white focus:outline-none focus:border-[#0F766E]"
              />
              {newOrgName.trim().length >= 2 && (
                <p className="text-xs text-slate-500 mt-1 font-mono">
                  Slug workspace: {generateTenantSlug(newOrgName)}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="new-org-plan" className="block text-xs font-medium text-slate-600 mb-1.5">
                Paket Workspace
              </label>
              <select
                id="new-org-plan"
                value={newOrgPlan}
                onChange={(e) => setNewOrgPlan(e.target.value as TenantPlan)}
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-[#0F766E]"
              >
                <option value="starter">Starter — Tim Kecil</option>
                <option value="team">Team — Kolaborasi Lintas Divisi</option>
                <option value="enterprise">Enterprise — Multi-Cabang</option>
              </select>
            </div>

            <button
              type="submit"
              disabled={creatingOrg}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg transition-colors disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              {creatingOrg ? 'Membuat Organisasi...' : 'Buat Organisasi Baru'}
            </button>
          </form>
        </section>

        {/* Right: Active Tenant Members & Access Control */}
        <section className="xl:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Anggota &amp; Hak Akses — {activeTenant.name}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                ID Organisasi: <span className="font-mono">{activeTenant.id}</span> ·{' '}
                {isCloudMode ? 'Tersinkronisasi Cloud' : 'Sesi Demo Lokal'}
              </p>
            </div>
            <div className="inline-flex items-center gap-1.5 text-xs text-slate-600">
              <ShieldCheck className="w-4 h-4 text-[#0F766E]" />
              <span>Isolasi per tenant aktif</span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">Nama Anggota</th>
                  <th className="py-3 px-4">UID</th>
                  <th className="py-3 px-4">Peran</th>
                  <th className="py-3 px-5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {members.map((m) => (
                  <tr key={m.uid} className="hover:bg-slate-50/70">
                    <td className="py-3 px-5 font-medium text-slate-900">
                      {m.displayName}
                      {m.uid === currentUserId && (
                        <span className="text-xs font-normal text-slate-500 ml-1.5">(Anda)</span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-500">{m.uid}</td>
                    <td className="py-3 px-4 capitalize text-xs font-medium text-slate-700">
                      {m.role}
                    </td>
                    <td className="py-3 px-5 text-right">
                      {canManage && m.role !== 'owner' && m.uid !== currentUserId ? (
                        <button
                          type="button"
                          onClick={() => void onRemoveMember(m.uid)}
                          aria-label={`Hapus anggota ${m.displayName}`}
                          className="inline-flex items-center gap-1 text-xs font-medium text-red-700 hover:underline"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Hapus
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {canManage && (
            <form
              onSubmit={handleAddMemberSubmit}
              className="p-5 border-t border-slate-200 bg-slate-50/60 space-y-4"
            >
              <div className="flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-[#0F766E]" />
                <h3 className="text-sm font-semibold text-slate-900">Tambah Anggota ke Organisasi</h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="member-uid-input" className="block text-xs font-medium text-slate-600 mb-1">
                    UID Pengguna
                  </label>
                  <input
                    id="member-uid-input"
                    type="text"
                    value={memberUid}
                    onChange={(e) => setMemberUid(e.target.value)}
                    placeholder="uid_rekan_tim"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 font-mono focus:outline-none focus:border-[#0F766E]"
                  />
                </div>
                <div>
                  <label htmlFor="member-name-input" className="block text-xs font-medium text-slate-600 mb-1">
                    Nama Tampilan
                  </label>
                  <input
                    id="member-name-input"
                    type="text"
                    value={memberName}
                    onChange={(e) => setMemberName(e.target.value)}
                    placeholder="Sinta Wijaya"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-[#0F766E]"
                  />
                </div>
                <div>
                  <label htmlFor="member-role-select" className="block text-xs font-medium text-slate-600 mb-1">
                    Peran RBAC
                  </label>
                  <select
                    id="member-role-select"
                    value={memberRole}
                    onChange={(e) => setMemberRole(e.target.value as 'admin' | 'member')}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-[#0F766E]"
                  >
                    <option value="member">Member</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>
              </div>
              <button
                type="submit"
                disabled={addingMember}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors disabled:opacity-50"
              >
                <UserPlus className="w-3.5 h-3.5" />
                {addingMember ? 'Menambahkan...' : 'Tambahkan Anggota'}
              </button>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
