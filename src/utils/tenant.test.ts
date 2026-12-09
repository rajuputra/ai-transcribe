import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canDeleteMeeting,
  canManageMembers,
  computeWorkspaceStats,
  filterMeetings,
  generateSafeId,
  generateTenantSlug,
  isValidEntityId,
} from './tenant';
import type { MeetingRecord } from '../types/meeting';

test('generateTenantSlug produces clean URL-safe slugs', () => {
  assert.equal(generateTenantSlug('PT Nusantara Digital!'), 'pt-nusantara-digital');
  assert.equal(generateTenantSlug('  Tim   Produk & AI  '), 'tim-produk-ai');
  assert.ok(generateTenantSlug('!@#').startsWith('org-'));
});

test('generateSafeId matches Firestore rules regex', () => {
  const id = generateSafeId('tenant');
  assert.equal(isValidEntityId(id), true);
  assert.equal(isValidEntityId('../bad/id'), false);
  assert.equal(isValidEntityId(''), false);
});

test('RBAC role helpers enforce owner, admin, and member rules', () => {
  assert.equal(canManageMembers('owner'), true);
  assert.equal(canManageMembers('admin'), true);
  assert.equal(canManageMembers('member'), false);

  assert.equal(canDeleteMeeting('member', 'userA', 'userA'), true);
  assert.equal(canDeleteMeeting('member', 'userA', 'userB'), false);
  assert.equal(canDeleteMeeting('admin', 'userA', 'userB'), true);
});

test('filterMeetings and computeWorkspaceStats filter and summarize accurately', () => {
  const base: MeetingRecord[] = [
    {
      id: 'm1',
      tenantId: 't1',
      authorId: 'u1',
      authorName: 'Ayu',
      title: 'Zoom Review Q4',
      source: 'meeting_audio',
      language: 'id-ID',
      status: 'completed',
      durationSec: 600,
      wordCount: 150,
      transcriptText: 'Pembahasan target Q4 dan migrasi database.',
      segments: [],
      summary: {
        executiveSummary: 'Migrasi database selesai minggu depan.',
        meetingType: 'Review',
        keyPoints: ['Migrasi'],
        decisions: [],
        actionItems: [
          { id: '1', task: 'Backup DB', owner: 'Budi', deadline: 'Besok', done: false },
          { id: '2', task: 'Review schema', owner: 'Ayu', deadline: 'Hari ini', done: true },
        ],
        topics: ['Database'],
      },
      tags: ['Zoom', 'Q4'],
      createdAtIso: '2026-12-08T08:00:00.000Z',
      updatedAtIso: '2026-12-08T08:00:00.000Z',
    },
    {
      id: 'm2',
      tenantId: 't1',
      authorId: 'u1',
      authorName: 'Ayu',
      title: 'Standup Harian',
      source: 'microphone',
      language: 'id-ID',
      status: 'draft',
      durationSec: 300,
      wordCount: 80,
      transcriptText: 'Update bug tampilan mobile.',
      segments: [],
      tags: ['Standup'],
      createdAtIso: '2026-12-08T09:00:00.000Z',
      updatedAtIso: '2026-12-08T09:00:00.000Z',
    },
  ];

  assert.equal(filterMeetings(base, { query: 'migrasi', source: 'all', hasSummaryOnly: false }).length, 1);
  assert.equal(filterMeetings(base, { query: '', source: 'microphone', hasSummaryOnly: false }).length, 1);
  assert.equal(filterMeetings(base, { query: '', source: 'all', hasSummaryOnly: true }).length, 1);

  const stats = computeWorkspaceStats(base);
  assert.equal(stats.totalMeetings, 2);
  assert.equal(stats.totalDurationSec, 900);
  assert.equal(stats.summarizedCount, 1);
  assert.equal(stats.openActionItems, 1);
});
