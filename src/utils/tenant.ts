import type { MeetingRecord, MeetingSource, TenantRole } from '../types/meeting';

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

export function isValidEntityId(id: string): boolean {
  return VALID_ID_REGEX.test(id);
}

export function generateTenantSlug(name: string): string {
  const slug = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 72);

  if (slug.length >= 2) return slug;
  return `org-${Math.random().toString(36).slice(2, 7)}`;
}

export function generateSafeId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20) || 'id';
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : Math.random().toString(36).slice(2, 14);
  return `${cleanPrefix}_${Date.now().toString(36)}_${rand}`;
}

export function canManageMembers(role: TenantRole): boolean {
  return role === 'owner' || role === 'admin';
}

export function canDeleteMeeting(role: TenantRole, authorId: string, currentUserId: string): boolean {
  return role === 'owner' || role === 'admin' || authorId === currentUserId;
}

export function filterMeetings(
  meetings: MeetingRecord[],
  options: {
    query: string;
    source: MeetingSource | 'all';
    hasSummaryOnly: boolean;
  }
): MeetingRecord[] {
  const q = options.query.trim().toLowerCase();

  return meetings.filter((m) => {
    if (options.source !== 'all' && m.source !== options.source) {
      return false;
    }
    if (options.hasSummaryOnly && !m.summary) {
      return false;
    }
    if (!q) return true;

    const inTitle = m.title.toLowerCase().includes(q);
    const inTranscript = m.transcriptText.toLowerCase().includes(q);
    const inTags = m.tags.some((t) => t.toLowerCase().includes(q));
    const inSummary = m.summary?.executiveSummary.toLowerCase().includes(q) ?? false;

    return inTitle || inTranscript || inTags || inSummary;
  });
}

export function computeWorkspaceStats(meetings: MeetingRecord[]) {
  const totalMeetings = meetings.length;
  const totalDurationSec = meetings.reduce((acc, m) => acc + (m.durationSec || 0), 0);
  const summarizedCount = meetings.filter((m) => Boolean(m.summary)).length;
  const openActionItems = meetings.reduce((acc, m) => {
    if (!m.summary) return acc;
    return acc + m.summary.actionItems.filter((a) => !a.done).length;
  }, 0);

  return {
    totalMeetings,
    totalDurationSec,
    summarizedCount,
    openActionItems,
  };
}
