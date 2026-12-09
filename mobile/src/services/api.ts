import type { MobileMeetingSummary } from '../storage/localHistory';

// Set to your deployed SuaraNote backend URL
const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3000';

export async function uploadAndTranscribeRecording(audioUri: string, language = 'id-ID'): Promise<string> {
  const form = new FormData();
  form.append('audio', {
    uri: audioUri,
    name: `meeting-${Date.now()}.m4a`,
    type: 'audio/m4a',
  } as unknown as Blob);
  form.append('language', language);

  const response = await fetch(`${API_BASE_URL}/api/transcribe-audio`, {
    method: 'POST',
    body: form,
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Gagal mentranskripsi audio.');
  }
  return String(data.transcript || '');
}

export async function requestMeetingSummary(
  title: string,
  transcript: string
): Promise<MobileMeetingSummary> {
  const response = await fetch(`${API_BASE_URL}/api/summarize`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, transcript, language: 'id' }),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Gagal membuat ringkasan AI.');
  }
  return data.summary as MobileMeetingSummary;
}
