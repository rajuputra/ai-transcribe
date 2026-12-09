import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendTranscriptSegment,
  buildTranscriptText,
  countWords,
  exportMeetingToMarkdown,
  formatDuration,
  parseRawTranscriptToSegments,
  sanitizeMeetingPayload,
} from './transcript';
import type { MeetingRecord } from '../types/meeting';

test('formatDuration handles seconds, minutes, and hours', () => {
  assert.equal(formatDuration(0), '00:00');
  assert.equal(formatDuration(65), '01:05');
  assert.equal(formatDuration(3661), '01:01:01');
  assert.equal(formatDuration(-10), '00:00');
});

test('countWords handles empty and multi-space strings', () => {
  assert.equal(countWords(''), 0);
  assert.equal(countWords('   '), 0);
  assert.equal(countWords('Rapat sprint  produk   kuartal tiga'), 5);
});

test('appendTranscriptSegment merges rapid chunks from same speaker and splits different speakers', () => {
  let segs = appendTranscriptSegment([], { speaker: 'Budi', text: 'Halo tim,', offsetSec: 2 });
  segs = appendTranscriptSegment(segs, { speaker: 'Budi', text: 'mari mulai rapat.', offsetSec: 5 });
  assert.equal(segs.length, 1);
  assert.equal(segs[0].text, 'Halo tim, mari mulai rapat.');

  segs = appendTranscriptSegment(segs, { speaker: 'Sinta', text: 'Siap, slide sudah tampil.', offsetSec: 7 });
  assert.equal(segs.length, 2);
  assert.equal(segs[1].speaker, 'Sinta');
  assert.equal(segs[1].timestampLabel, '00:07');
});

test('parseRawTranscriptToSegments parses speaker labels cleanly', () => {
  const raw = 'Moderator: Selamat pagi semua.\nRaka: Laporan backend sudah selesai.';
  const segs = parseRawTranscriptToSegments(raw);
  assert.equal(segs.length, 2);
  assert.equal(segs[0].speaker, 'Moderator');
  assert.equal(segs[1].text, 'Laporan backend sudah selesai.');
});

test('sanitizeMeetingPayload enforces blueprint limits and deduplicates tags', () => {
  const longTitle = 'A'.repeat(250);
  const segs = appendTranscriptSegment([], { speaker: 'Host', text: 'Diskusi target rilis v2.', offsetSec: 10 });
  const sanitized = sanitizeMeetingPayload({
    title: longTitle,
    segments: segs,
    tags: ['Zoom', 'zoom ', 'Zoom', 'Rilis', ''],
  });
  assert.equal(sanitized.title.length, 160);
  assert.equal(sanitized.wordCount, 4);
  assert.ok(sanitized.tags.length <= 10);
  assert.equal(sanitized.transcriptText, buildTranscriptText(sanitized.segments));
});

test('exportMeetingToMarkdown renders summary, action items, and transcript', () => {
  const meeting: MeetingRecord = {
    id: 'm1',
    tenantId: 't1',
    authorId: 'u1',
    authorName: 'Raka',
    title: 'Sinkronisasi Rilis Mobile',
    source: 'meeting_audio',
    language: 'id-ID',
    status: 'completed',
    durationSec: 185,
    wordCount: 12,
    transcriptText: '[00:00] Raka: Kita rilis aplikasi React Native hari Jumat.',
    segments: [
      {
        id: 's1',
        speaker: 'Raka',
        text: 'Kita rilis aplikasi React Native hari Jumat.',
        offsetSec: 0,
        timestampLabel: '00:00',
      },
    ],
    summary: {
      executiveSummary: 'Tim menyepakati rilis aplikasi mobile hari Jumat.',
      meetingType: 'Release Sync',
      keyPoints: ['Kesiapan build Android & iOS'],
      decisions: ['Rilis dilakukan Jumat pukul 14.00 WIB'],
      actionItems: [{ id: 'a1', task: 'Uji simpan lokal HP', owner: 'Dina', deadline: 'Kamis', done: false }],
      topics: ['React Native', 'Rilis'],
    },
    tags: ['Mobile'],
    createdAtIso: '2026-12-08T09:00:00.000Z',
    updatedAtIso: '2026-12-08T09:05:00.000Z',
  };

  const md = exportMeetingToMarkdown(meeting, 'PT Nusantara Digital');
  assert.ok(md.includes('# Sinkronisasi Rilis Mobile'));
  assert.ok(md.includes('PT Nusantara Digital'));
  assert.ok(md.includes('- [ ] Uji simpan lokal HP — *Dina* (Kamis)'));
  assert.ok(md.includes('**[00:00] Raka:** Kita rilis aplikasi React Native hari Jumat.'));
});
