import type { MeetingRecord, MeetingSummary, TranscriptSegment } from '../types/meeting';

export const BLUEPRINT_LIMITS = {
  TITLE_MAX: 160,
  TRANSCRIPT_MAX: 80000,
  SEGMENTS_MAX: 200,
  TAGS_MAX: 10,
  TAG_LENGTH_MAX: 40,
  SPEAKER_MAX: 60,
  SEGMENT_TEXT_MAX: 1200,
  AUTHOR_NAME_MAX: 100,
} as const;

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0) {
    return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}:${pad(secs)}`;
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

export function buildTranscriptText(segments: TranscriptSegment[]): string {
  return segments
    .map((seg) => `[${seg.timestampLabel}] ${seg.speaker}: ${seg.text}`)
    .join('\n')
    .slice(0, BLUEPRINT_LIMITS.TRANSCRIPT_MAX);
}

export function appendTranscriptSegment(
  segments: TranscriptSegment[],
  input: { speaker: string; text: string; offsetSec: number }
): TranscriptSegment[] {
  const cleanText = input.text.trim().slice(0, BLUEPRINT_LIMITS.SEGMENT_TEXT_MAX);
  if (!cleanText) return segments;

  const cleanSpeaker = (input.speaker.trim() || 'Pembicara 1').slice(0, BLUEPRINT_LIMITS.SPEAKER_MAX);
  const safeOffset = Math.max(0, Math.floor(input.offsetSec));

  const last = segments[segments.length - 1];
  // Merge consecutive chunks from the same speaker within 6 seconds if short
  if (
    last &&
    last.speaker === cleanSpeaker &&
    safeOffset - last.offsetSec <= 6 &&
    last.text.length + cleanText.length + 1 <= BLUEPRINT_LIMITS.SEGMENT_TEXT_MAX
  ) {
    const merged: TranscriptSegment = {
      ...last,
      text: `${last.text} ${cleanText}`.trim(),
    };
    return [...segments.slice(0, -1), merged];
  }

  const next: TranscriptSegment = {
    id: `seg-${segments.length + 1}-${safeOffset}`,
    speaker: cleanSpeaker,
    text: cleanText,
    offsetSec: safeOffset,
    timestampLabel: formatDuration(safeOffset),
  };

  return [...segments, next].slice(-BLUEPRINT_LIMITS.SEGMENTS_MAX);
}

export function parseRawTranscriptToSegments(raw: string): TranscriptSegment[] {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const segments: TranscriptSegment[] = [];
  lines.forEach((line, index) => {
    const speakerMatch = line.match(/^([^:]{2,40}):\s+(.+)$/);
    const speaker = speakerMatch ? speakerMatch[1].trim() : `Pembicara ${(index % 2) + 1}`;
    const text = speakerMatch ? speakerMatch[2].trim() : line;
    const offsetSec = index * 12;
    segments.push({
      id: `seg-${index + 1}-${offsetSec}`,
      speaker: speaker.slice(0, BLUEPRINT_LIMITS.SPEAKER_MAX),
      text: text.slice(0, BLUEPRINT_LIMITS.SEGMENT_TEXT_MAX),
      offsetSec,
      timestampLabel: formatDuration(offsetSec),
    });
  });

  return segments.slice(0, BLUEPRINT_LIMITS.SEGMENTS_MAX);
}

export function sanitizeMeetingPayload(input: {
  title: string;
  segments: TranscriptSegment[];
  tags: string[];
  summary?: MeetingSummary;
}) {
  const title = input.title.trim().slice(0, BLUEPRINT_LIMITS.TITLE_MAX);
  const segments = input.segments.slice(0, BLUEPRINT_LIMITS.SEGMENTS_MAX).map((seg, i) => ({
    id: (seg.id || `seg-${i + 1}`).slice(0, 64),
    speaker: (seg.speaker || 'Pembicara').trim().slice(0, BLUEPRINT_LIMITS.SPEAKER_MAX),
    text: seg.text.trim().slice(0, BLUEPRINT_LIMITS.SEGMENT_TEXT_MAX),
    offsetSec: Math.max(0, Math.floor(seg.offsetSec || 0)),
    timestampLabel: seg.timestampLabel || formatDuration(seg.offsetSec || 0),
  }));
  const transcriptText = buildTranscriptText(segments);
  const tags = Array.from(
    new Set(
      input.tags
        .map((t) => t.trim().slice(0, BLUEPRINT_LIMITS.TAG_LENGTH_MAX))
        .filter(Boolean)
    )
  ).slice(0, BLUEPRINT_LIMITS.TAGS_MAX);

  return {
    title,
    segments,
    transcriptText,
    wordCount: countWords(segments.map((s) => s.text).join(' ')),
    tags,
    summary: input.summary,
  };
}

export function exportMeetingToMarkdown(meeting: MeetingRecord, tenantName: string): string {
  const lines: string[] = [
    `# ${meeting.title}`,
    '',
    `- **Organisasi:** ${tenantName}`,
    `- **Tanggal:** ${new Date(meeting.createdAtIso).toLocaleString('id-ID')}`,
    `- **Durasi:** ${formatDuration(meeting.durationSec)}`,
    `- **Jumlah Kata:** ${meeting.wordCount}`,
    `- **Sumber:** ${meeting.source}`,
    '',
  ];

  if (meeting.summary) {
    lines.push('## Ringkasan Eksekutif', '', meeting.summary.executiveSummary, '');
    if (meeting.summary.keyPoints.length > 0) {
      lines.push('## Poin Utama', '');
      meeting.summary.keyPoints.forEach((pt) => lines.push(`- ${pt}`));
      lines.push('');
    }
    if (meeting.summary.decisions.length > 0) {
      lines.push('## Keputusan Rapat', '');
      meeting.summary.decisions.forEach((d) => lines.push(`- ${d}`));
      lines.push('');
    }
    if (meeting.summary.actionItems.length > 0) {
      lines.push('## Daftar Tugas (Action Items)', '');
      meeting.summary.actionItems.forEach((item) => {
        lines.push(`- [${item.done ? 'x' : ' '}] ${item.task} — *${item.owner}* (${item.deadline})`);
      });
      lines.push('');
    }
  }

  lines.push('## Transkrip Lengkap', '');
  meeting.segments.forEach((seg) => {
    lines.push(`**[${seg.timestampLabel}] ${seg.speaker}:** ${seg.text}`);
    lines.push('');
  });

  return lines.join('\n');
}

export function pcmFloat32ToBase64(float32: Float32Array): string {
  const int16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const clamped = Math.max(-1, Math.min(1, float32[i]));
    int16[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}
