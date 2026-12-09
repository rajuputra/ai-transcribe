import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Audio } from 'expo-av';
import {
  deleteMeetingFromPhone,
  loadLocalMeetings,
  saveMeetingToPhone,
  type LocalMeetingItem,
} from './src/storage/localHistory';
import { requestMeetingSummary, uploadAndTranscribeRecording } from './src/services/api';

export default function App() {
  const [title, setTitle] = useState('');
  const [recording, setRecording] = useState<Audio.Recording | null>(null);
  const [transcript, setTranscript] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<LocalMeetingItem[]>([]);

  useEffect(() => {
    void loadLocalMeetings().then(setHistory);
  }, []);

  async function toggleRecording() {
    setError(null);
    if (recording) {
      setBusy(true);
      try {
        await recording.stopAndUnloadAsync();
        const uri = recording.getURI();
        setRecording(null);
        if (uri) {
          const text = await uploadAndTranscribeRecording(uri, 'id-ID');
          setTranscript(text);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Gagal memproses rekaman.');
      } finally {
        setBusy(false);
      }
      return;
    }

    const permission = await Audio.requestPermissionsAsync();
    if (!permission.granted) {
      setError('Izin mikrofon diperlukan untuk merekam percakapan.');
      return;
    }
    await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true });
    const { recording: rec } = await Audio.Recording.createAsync(
      Audio.RecordingOptionsPresets.HIGH_QUALITY
    );
    setRecording(rec);
  }

  async function summarizeAndSaveLocal() {
    if (!transcript.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const meetingTitle = title.trim() || `Catatan Rapat ${new Date().toLocaleDateString('id-ID')}`;
      const summary = await requestMeetingSummary(meetingTitle, transcript);
      const next = await saveMeetingToPhone({
        id: `rn_${Date.now()}`,
        title: meetingTitle,
        transcriptText: transcript,
        durationSec: 120,
        savedAtIso: new Date().toISOString(),
        summary,
      });
      setHistory(next);
      setTitle('');
      setTranscript('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan ke HP.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.brand}>SuaraNote Mobile</Text>
      <Text style={styles.subtitle}>Transkripsi langsung & simpan riwayat ke penyimpanan HP</Text>

      <TextInput
        value={title}
        onChangeText={setTitle}
        placeholder="Judul percakapan atau rapat..."
        style={styles.input}
      />

      <TouchableOpacity
        onPress={toggleRecording}
        style={[styles.primaryBtn, recording ? styles.stopBtn : null]}
      >
        <Text style={styles.primaryBtnText}>
          {recording ? 'Hentikan & Transkripsikan' : 'Mulai Rekam Percakapan'}
        </Text>
      </TouchableOpacity>

      {busy && <ActivityIndicator style={{ marginVertical: 12 }} color="#0F766E" />}
      {error && <Text style={styles.error}>{error}</Text>}

      {transcript ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Hasil Transkrip</Text>
          <Text style={styles.body}>{transcript}</Text>
          <TouchableOpacity onPress={summarizeAndSaveLocal} style={styles.secondaryBtn}>
            <Text style={styles.secondaryBtnText}>Ringkas AI & Simpan ke HP</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <Text style={styles.sectionHeader}>Riwayat di Penyimpanan HP ({history.length})</Text>
      <FlatList
        data={history}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{item.title}</Text>
            <Text style={styles.meta}>{new Date(item.savedAtIso).toLocaleString('id-ID')}</Text>
            {item.summary ? <Text style={styles.body}>{item.summary.executiveSummary}</Text> : null}
            <TouchableOpacity onPress={() => void deleteMeetingFromPhone(item.id).then(setHistory)}>
              <Text style={styles.deleteText}>Hapus dari HP</Text>
            </TouchableOpacity>
          </View>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC', padding: 20 },
  brand: { fontSize: 22, fontWeight: '700', color: '#0F172A' },
  subtitle: { fontSize: 13, color: '#475569', marginBottom: 16 },
  input: {
    backgroundColor: '#FFFFFF',
    borderColor: '#CBD5E1',
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
  },
  primaryBtn: { backgroundColor: '#0F766E', padding: 14, borderRadius: 10, alignItems: 'center' },
  stopBtn: { backgroundColor: '#DC2626' },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '600' },
  secondaryBtn: { backgroundColor: '#0F172A', padding: 12, borderRadius: 8, marginTop: 12, alignItems: 'center' },
  secondaryBtnText: { color: '#FFFFFF', fontWeight: '600' },
  sectionHeader: { fontSize: 15, fontWeight: '600', color: '#0F172A', marginTop: 20, marginBottom: 8 },
  card: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 10, padding: 14, marginBottom: 10 },
  cardTitle: { fontSize: 15, fontWeight: '600', color: '#0F172A' },
  meta: { fontSize: 12, color: '#64748B', marginBottom: 6 },
  body: { fontSize: 13, color: '#334155', lineHeight: 20 },
  deleteText: { fontSize: 12, color: '#DC2626', marginTop: 8, fontWeight: '600' },
  error: { color: '#DC2626', fontSize: 13, marginTop: 8 },
});
