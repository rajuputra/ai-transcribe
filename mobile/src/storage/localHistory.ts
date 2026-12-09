import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system';

const HISTORY_INDEX_KEY = '@suaranote/local_history_v1';

export interface MobileMeetingSummary {
  executiveSummary: string;
  meetingType: string;
  keyPoints: string[];
  decisions: string[];
  actionItems: Array<{
    id: string;
    task: string;
    owner: string;
    deadline: string;
    done: boolean;
  }>;
  topics: string[];
}

export interface LocalMeetingItem {
  id: string;
  title: string;
  transcriptText: string;
  durationSec: number;
  savedAtIso: string;
  summary?: MobileMeetingSummary;
}

export async function loadLocalMeetings(): Promise<LocalMeetingItem[]> {
  const raw = await AsyncStorage.getItem(HISTORY_INDEX_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveMeetingToPhone(item: LocalMeetingItem): Promise<LocalMeetingItem[]> {
  const existing = await loadLocalMeetings();
  const next = [item, ...existing.filter((m) => m.id !== item.id)];
  await AsyncStorage.setItem(HISTORY_INDEX_KEY, JSON.stringify(next));

  // Also persist an offline readable backup file in the app's document directory
  const dir = `${FileSystem.documentDirectory}suaranote/`;
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  await FileSystem.writeAsStringAsync(
    `${dir}${item.id}.json`,
    JSON.stringify(item, null, 2),
    { encoding: FileSystem.EncodingType.UTF8 }
  );

  return next;
}

export async function deleteMeetingFromPhone(id: string): Promise<LocalMeetingItem[]> {
  const existing = await loadLocalMeetings();
  const next = existing.filter((m) => m.id !== id);
  await AsyncStorage.setItem(HISTORY_INDEX_KEY, JSON.stringify(next));
  const filePath = `${FileSystem.documentDirectory}suaranote/${id}.json`;
  const info = await FileSystem.getInfoAsync(filePath);
  if (info.exists) {
    await FileSystem.deleteAsync(filePath, { idempotent: true });
  }
  return next;
}
