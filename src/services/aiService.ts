import type { MeetingSummary } from '../types/meeting';

export async function summarizeTranscript(params: {
  transcript: string;
  title: string;
  language?: 'id' | 'en';
}): Promise<MeetingSummary> {
  const res = await fetch('/api/summarize', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Gagal merangkum percakapan (HTTP ${res.status}).`);
  }

  return data.summary as MeetingSummary;
}

export async function transcribeUploadedAudio(file: File, language: string): Promise<string> {
  const form = new FormData();
  form.append('audio', file);
  form.append('language', language);

  const res = await fetch('/api/transcribe-audio', {
    method: 'POST',
    body: form,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Gagal mentranskripsi file audio (HTTP ${res.status}).`);
  }

  return String(data.transcript || '');
}
