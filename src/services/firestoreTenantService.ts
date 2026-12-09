import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  MeetingRecord,
  MeetingSource,
  MeetingSummary,
  TenantMember,
  TenantPlan,
  TenantRole,
  TenantWorkspace,
  TranscriptSegment,
} from '../types/meeting';
import { generateSafeId, generateTenantSlug, isValidEntityId } from '../utils/tenant';
import { sanitizeMeetingPayload } from '../utils/transcript';

function tsToIso(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

export async function syncUserProfileAndWorkspaces(user: User): Promise<TenantWorkspace[]> {
  const userPath = `users/${user.uid}`;
  const displayName = (user.displayName || user.email?.split('@')[0] || 'Pengguna').slice(0, 100);
  const email = (user.email || '').slice(0, 254);

  try {
    const userRef = doc(db, 'users', user.uid);
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        email,
        displayName,
        ...(user.photoURL ? { photoURL: user.photoURL.slice(0, 500) } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(userRef, {
        displayName,
        email,
        ...(user.photoURL ? { photoURL: user.photoURL.slice(0, 500) } : {}),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }

  const workspacesPath = `userTenants/${user.uid}/workspaces`;
  let workspaces: TenantWorkspace[] = [];
  try {
    const q = query(
      collection(db, 'userTenants', user.uid, 'workspaces'),
      where('userId', '==', user.uid),
      limit(25)
    );
    const snap = await getDocs(q);
    workspaces = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.tenantId || d.id),
        name: String(data.tenantName || 'Workspace'),
        slug: String(data.tenantSlug || 'workspace'),
        plan: 'team',
        ownerId: data.role === 'owner' ? user.uid : '',
        role: (data.role as TenantRole) || 'member',
        createdAtIso: tsToIso(data.joinedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, workspacesPath);
  }

  if (workspaces.length === 0) {
    const created = await createTenantWorkspace(user, `Workspace ${displayName.split(' ')[0]}`, 'team');
    workspaces = [created];
  }

  return workspaces;
}

export async function createTenantWorkspace(
  user: User,
  name: string,
  plan: TenantPlan = 'team'
): Promise<TenantWorkspace> {
  const cleanName = name.trim().slice(0, 80);
  if (cleanName.length < 2) {
    throw new Error('Nama organisasi minimal 2 karakter.');
  }
  const tenantId = generateSafeId('tenant');
  const slug = generateTenantSlug(cleanName);
  const displayName = (user.displayName || user.email?.split('@')[0] || 'Pemilik').slice(0, 100);
  const path = `tenants/${tenantId}`;

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'tenants', tenantId), {
      id: tenantId,
      name: cleanName,
      slug,
      plan,
      ownerId: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'tenants', tenantId, 'members', user.uid), {
      uid: user.uid,
      tenantId,
      displayName,
      role: 'owner',
      joinedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'userTenants', user.uid, 'workspaces', tenantId), {
      tenantId,
      userId: user.uid,
      tenantName: cleanName,
      tenantSlug: slug,
      role: 'owner',
      joinedAt: serverTimestamp(),
    });
    await batch.commit();

    return {
      id: tenantId,
      name: cleanName,
      slug,
      plan,
      ownerId: user.uid,
      role: 'owner',
      createdAtIso: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchTenantMembers(tenantId: string): Promise<TenantMember[]> {
  const path = `tenants/${tenantId}/members`;
  try {
    const q = query(
      collection(db, 'tenants', tenantId, 'members'),
      where('tenantId', '==', tenantId),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: String(data.uid || d.id),
        tenantId: String(data.tenantId || tenantId),
        displayName: String(data.displayName || 'Anggota'),
        role: (data.role as TenantRole) || 'member',
        joinedAtIso: tsToIso(data.joinedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addTenantMember(
  tenant: TenantWorkspace,
  memberUid: string,
  displayName: string,
  role: 'admin' | 'member'
): Promise<TenantMember> {
  const cleanUid = memberUid.trim();
  const cleanName = displayName.trim().slice(0, 100);
  if (!isValidEntityId(cleanUid)) {
    throw new Error('UID anggota tidak valid (hanya huruf, angka, garis bawah, atau tanda hubung).');
  }
  if (cleanName.length < 1) {
    throw new Error('Nama anggota wajib diisi.');
  }

  const path = `tenants/${tenant.id}/members/${cleanUid}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'tenants', tenant.id, 'members', cleanUid), {
      uid: cleanUid,
      tenantId: tenant.id,
      displayName: cleanName,
      role,
      joinedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'userTenants', cleanUid, 'workspaces', tenant.id), {
      tenantId: tenant.id,
      userId: cleanUid,
      tenantName: tenant.name.slice(0, 80),
      tenantSlug: tenant.slug.slice(0, 80),
      role,
      joinedAt: serverTimestamp(),
    });
    await batch.commit();

    return {
      uid: cleanUid,
      tenantId: tenant.id,
      displayName: cleanName,
      role,
      joinedAtIso: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeTenantMember(tenantId: string, memberUid: string): Promise<void> {
  const path = `tenants/${tenantId}/members/${memberUid}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'tenants', tenantId, 'members', memberUid));
    batch.delete(doc(db, 'userTenants', memberUid, 'workspaces', tenantId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchTenantMeetings(tenantId: string): Promise<MeetingRecord[]> {
  const path = `tenants/${tenantId}/meetings`;
  try {
    const q = query(
      collection(db, 'tenants', tenantId, 'meetings'),
      where('tenantId', '==', tenantId),
      limit(50)
    );
    const snap = await getDocs(q);
    const records: MeetingRecord[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id || d.id),
        tenantId: String(data.tenantId || tenantId),
        authorId: String(data.authorId || ''),
        authorName: String(data.authorName || 'Anggota'),
        title: String(data.title || 'Rapat Tanpa Judul'),
        source: (data.source as MeetingSource) || 'microphone',
        language: String(data.language || 'id-ID'),
        status: data.status || 'completed',
        durationSec: Number(data.durationSec || 0),
        wordCount: Number(data.wordCount || 0),
        transcriptText: String(data.transcriptText || ''),
        segments: Array.isArray(data.segments) ? (data.segments as TranscriptSegment[]) : [],
        summary: data.summary ? (data.summary as MeetingSummary) : undefined,
        tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
        createdAtIso: tsToIso(data.createdAt),
        updatedAtIso: tsToIso(data.updatedAt),
      };
    });

    return records.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveMeetingToTenant(
  tenantId: string,
  user: User,
  input: {
    title: string;
    source: MeetingSource;
    language: string;
    durationSec: number;
    segments: TranscriptSegment[];
    tags: string[];
    summary?: MeetingSummary;
  }
): Promise<MeetingRecord> {
  const sanitized = sanitizeMeetingPayload({
    title: input.title,
    segments: input.segments,
    tags: input.tags,
    summary: input.summary,
  });

  if (!sanitized.title) {
    throw new Error('Judul rapat wajib diisi.');
  }

  const meetingId = generateSafeId('meet');
  const authorName = (user.displayName || user.email?.split('@')[0] || 'Pengguna').slice(0, 100);
  const path = `tenants/${tenantId}/meetings/${meetingId}`;

  const docPayload: Record<string, unknown> = {
    id: meetingId,
    tenantId,
    authorId: user.uid,
    authorName,
    title: sanitized.title,
    source: input.source,
    language: (input.language || 'id-ID').slice(0, 20),
    status: sanitized.summary ? 'completed' : 'draft',
    durationSec: Math.min(86400, Math.max(0, Math.floor(input.durationSec))),
    wordCount: Math.min(200000, sanitized.wordCount),
    transcriptText: sanitized.transcriptText,
    segments: sanitized.segments,
    tags: sanitized.tags,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (sanitized.summary) {
    docPayload.summary = sanitized.summary;
  }

  try {
    await setDoc(doc(db, 'tenants', tenantId, 'meetings', meetingId), docPayload);
    const nowIso = new Date().toISOString();
    return {
      id: meetingId,
      tenantId,
      authorId: user.uid,
      authorName,
      title: sanitized.title,
      source: input.source,
      language: (input.language || 'id-ID').slice(0, 20),
      status: sanitized.summary ? 'completed' : 'draft',
      durationSec: Math.min(86400, Math.max(0, Math.floor(input.durationSec))),
      wordCount: sanitized.wordCount,
      transcriptText: sanitized.transcriptText,
      segments: sanitized.segments,
      summary: sanitized.summary,
      tags: sanitized.tags,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateMeetingSummaryInTenant(
  tenantId: string,
  meetingId: string,
  summary: MeetingSummary
): Promise<void> {
  const path = `tenants/${tenantId}/meetings/${meetingId}`;
  try {
    await updateDoc(doc(db, 'tenants', tenantId, 'meetings', meetingId), {
      summary,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMeetingFromTenant(tenantId: string, meetingId: string): Promise<void> {
  const path = `tenants/${tenantId}/meetings/${meetingId}`;
  try {
    await deleteDoc(doc(db, 'tenants', tenantId, 'meetings', meetingId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
