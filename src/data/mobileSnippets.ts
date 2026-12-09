export interface MobileCodeFile {
  id: string;
  filename: string;
  purpose: string;
  code: string;
}

export const MOBILE_CODE_FILES: MobileCodeFile[] = [
  {
    id: 'local-history',
    filename: 'mobile/src/storage/localHistory.ts',
    purpose: 'Menyimpan transkrip & rangkuman AI ke penyimpanan lokal HP (AsyncStorage + FileSystem)',
    code: `import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system';

const HISTORY_INDEX_KEY = '@suaranote/local_history_v1';

export async function saveMeetingToPhone(item) {
  const raw = await AsyncStorage.getItem(HISTORY_INDEX_KEY);
  const existing = raw ? JSON.parse(raw) : [];
  const next = [item, ...existing.filter((m) => m.id !== item.id)];
  await AsyncStorage.setItem(HISTORY_INDEX_KEY, JSON.stringify(next));

  const dir = \`\${FileSystem.documentDirectory}suaranote/\`;
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  await FileSystem.writeAsStringAsync(
    \`\${dir}\${item.id}.json\`,
    JSON.stringify(item, null, 2),
    { encoding: FileSystem.EncodingType.UTF8 }
  );
  return next;
}`,
  },
  {
    id: 'mobile-api',
    filename: 'mobile/src/services/api.ts',
    purpose: 'Menghubungkan aplikasi React Native ke backend transkripsi & ringkasan AI',
    code: `const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3000';

export async function uploadAndTranscribeRecording(audioUri, language = 'id-ID') {
  const form = new FormData();
  form.append('audio', {
    uri: audioUri,
    name: \`meeting-\${Date.now()}.m4a\`,
    type: 'audio/m4a',
  });
  form.append('language', language);

  const res = await fetch(\`\${API_BASE_URL}/api/transcribe-audio\`, {
    method: 'POST',
    body: form,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Gagal mentranskripsi audio.');
  return data.transcript;
}

export async function requestMeetingSummary(title, transcript) {
  const res = await fetch(\`\${API_BASE_URL}/api/summarize\`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, transcript, language: 'id' }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Gagal membuat ringkasan AI.');
  return data.summary;
}`,
  },
  {
    id: 'mobile-app',
    filename: 'mobile/App.tsx',
    purpose: 'Layar utama React Native (Expo AV) untuk rekam rapat, ringkas AI, dan baca riwayat offline',
    code: `import React, { useEffect, useState } from 'react';
import { Audio } from 'expo-av';
import { loadLocalMeetings, saveMeetingToPhone } from './src/storage/localHistory';
import { requestMeetingSummary, uploadAndTranscribeRecording } from './src/services/api';

// Rekam dengan expo-av -> kirim ke /api/transcribe-audio -> ringkas via /api/summarize
// lalu simpan otomatis ke penyimpanan HP (AsyncStorage + FileSystem).`,
  },
  {
    id: 'postgres-rls',
    filename: 'db/postgres-multitenant-schema.sql',
    purpose: 'Skema PostgreSQL Multi-Tenant dengan Row-Level Security (RLS) untuk deployment SQL',
    code: `CREATE TABLE tenants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(80) NOT NULL,
  slug VARCHAR(80) NOT NULL UNIQUE,
  plan VARCHAR(20) NOT NULL DEFAULT 'team',
  owner_id UUID NOT NULL REFERENCES users(id)
);

ALTER TABLE meetings ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation_select ON meetings
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM tenant_members tm
      WHERE tm.tenant_id = meetings.tenant_id
        AND tm.user_id = current_setting('app.current_user_id', true)::uuid
    )
  );`,
  },
];
