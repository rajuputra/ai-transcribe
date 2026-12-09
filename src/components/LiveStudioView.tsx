import React, { useEffect, useRef, useState } from 'react';
import {
  CheckSquare,
  FileAudio,
  FileText,
  Mic,
  MonitorSpeaker,
  Play,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Square,
  Upload,
} from 'lucide-react';
import { LIVE_DEMO_SCRIPT } from '../data/demoData';
import { summarizeTranscript, transcribeUploadedAudio } from '../services/aiService';
import type { MeetingSource, MeetingSummary, TranscriptSegment } from '../types/meeting';
import {
  appendTranscriptSegment,
  buildTranscriptText,
  countWords,
  formatDuration,
  parseRawTranscriptToSegments,
  pcmFloat32ToBase64,
} from '../utils/transcript';

interface LiveStudioViewProps {
  tenantName: string;
  isCloudMode: boolean;
  onSaveMeeting: (payload: {
    title: string;
    source: MeetingSource;
    language: string;
    durationSec: number;
    segments: TranscriptSegment[];
    tags: string[];
    summary?: MeetingSummary;
  }) => Promise<void>;
  onOpenHistory: () => void;
}

const SOURCE_OPTIONS: Array<{ id: MeetingSource; label: string; hint: string }> = [
  { id: 'microphone', label: 'Mikrofon', hint: 'Rekam suara dari mikrofon perangkat' },
  { id: 'meeting_audio', label: 'Audio Zoom', hint: 'Tangkap audio tab rapat Zoom / Meet' },
  { id: 'upload', label: 'Unggah Audio', hint: 'Transkripsi file MP3, WAV, WebM, M4A' },
  { id: 'demo', label: 'Simulasi', hint: 'Uji alur live transcribe tanpa mikrofon' },
];

export function LiveStudioView({
  tenantName,
  isCloudMode,
  onSaveMeeting,
  onOpenHistory,
}: LiveStudioViewProps) {
  const [title, setTitle] = useState('');
  const [source, setSource] = useState<MeetingSource>('microphone');
  const [language, setLanguage] = useState('id-ID');
  const [activeSpeaker, setActiveSpeaker] = useState('Pembicara 1');
  const [tagsInput, setTagsInput] = useState('Rapat, Zoom');

  const [isRecording, setIsRecording] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [audioLevel, setAudioLevel] = useState(0);

  const [segments, setSegments] = useState<TranscriptSegment[]>([]);
  const [interimText, setInterimText] = useState('');
  const [manualNote, setManualNote] = useState('');

  const [summary, setSummary] = useState<MeetingSummary | null>(null);
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Refs to avoid stale closures inside audio/websocket/timer callbacks
  const wsRef = useRef<WebSocket | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const timerRef = useRef<number | null>(null);
  const demoTimerRef = useRef<number | null>(null);
  const elapsedRef = useRef(0);
  const speakerRef = useRef(activeSpeaker);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    speakerRef.current = activeSpeaker;
  }, [activeSpeaker]);

  useEffect(() => {
    elapsedRef.current = elapsedSec;
  }, [elapsedSec]);

  const stopAllStreams = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (demoTimerRef.current) {
      window.clearInterval(demoTimerRef.current);
      demoTimerRef.current = null;
    }
    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {
        // ignore
      }
      processorRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }
    setIsRecording(false);
    setIsConnecting(false);
    setAudioLevel(0);
    setInterimText('');
  };

  useEffect(() => {
    return () => {
      stopAllStreams();
    };
  }, []);

  const startDemoSimulation = () => {
    stopAllStreams();
    setErrorMessage(null);
    setStatusNotice('Simulasi percakapan Zoom sedang berjalan...');
    if (!title.trim()) {
      setTitle('Evaluasi Sprint Mingguan (Simulasi Zoom)');
    }
    setSource('demo');
    setIsRecording(true);
    let stepIndex = 0;

    timerRef.current = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);

    const pushStep = () => {
      const item = LIVE_DEMO_SCRIPT[stepIndex];
      if (!item) {
        stopAllStreams();
        setStatusNotice('Simulasi selesai. Anda dapat menekan "Ringkas dengan AI" atau simpan ke riwayat.');
        return;
      }
      setInterimText(`${item.speaker}: ${item.text.slice(0, 42)}...`);
      setAudioLevel(0.65);
      window.setTimeout(() => {
        setSegments((prev) =>
          appendTranscriptSegment(prev, {
            speaker: item.speaker,
            text: item.text,
            offsetSec: elapsedRef.current + stepIndex * 8,
          })
        );
        setInterimText('');
        setAudioLevel(0.2);
      }, 350);
      stepIndex += 1;
    };

    pushStep();
    demoTimerRef.current = window.setInterval(pushStep, 1100);
  };

  const startLiveAudioCapture = async (captureSource: 'microphone' | 'meeting_audio') => {
    stopAllStreams();
    setErrorMessage(null);
    setStatusNotice(null);
    setIsConnecting(true);

    try {
      let stream: MediaStream;
      if (captureSource === 'meeting_audio') {
        if (!navigator.mediaDevices?.getDisplayMedia) {
          throw new Error('Browser tidak mendukung tangkap audio tab. Gunakan Mikrofon atau Unggah Rekaman.');
        }
        stream = await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: true,
        });
        if (stream.getAudioTracks().length === 0) {
          stream.getTracks().forEach((t) => t.stop());
          throw new Error('Centang opsi "Share tab audio" saat memilih tab Zoom / Google Meet.');
        }
      } else {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Mikrofon tidak tersedia di browser ini. Coba mode Simulasi Rapat atau Unggah Rekaman.');
        }
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            channelCount: 1,
          },
        });
      }

      mediaStreamRef.current = stream;

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(
        `${protocol}//${window.location.host}/api/live-transcribe?lang=${encodeURIComponent(language)}`
      );
      wsRef.current = ws;

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'ready') {
            setIsConnecting(false);
            setIsRecording(true);
            setStatusNotice('Transkripsi langsung aktif. Mulai berbicara untuk melihat teks secara real-time.');
          } else if (msg.type === 'interim' && typeof msg.text === 'string') {
            setInterimText(msg.text);
          } else if (msg.type === 'final' && typeof msg.text === 'string') {
            setInterimText('');
            setSegments((prev) =>
              appendTranscriptSegment(prev, {
                speaker: speakerRef.current,
                text: msg.text,
                offsetSec: elapsedRef.current,
              })
            );
          } else if (msg.type === 'error') {
            setErrorMessage(msg.message || 'Koneksi transkripsi langsung mengalami kendala.');
            stopAllStreams();
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onerror = () => {
        setErrorMessage('Gagal terhubung ke layanan live transcribe backend.');
        stopAllStreams();
      };

      ws.onopen = () => {
        const audioCtx = new AudioContext({ sampleRate: 16000 });
        audioCtxRef.current = audioCtx;
        const audioOnlyStream = new MediaStream(stream.getAudioTracks());
        const mediaSource = audioCtx.createMediaStreamSource(audioOnlyStream);
        const processor = audioCtx.createScriptProcessor(4096, 1, 1);
        processorRef.current = processor;

        processor.onaudioprocess = (e) => {
          const samples = e.inputBuffer.getChannelData(0);
          let sum = 0;
          for (let i = 0; i < samples.length; i++) {
            sum += samples[i] * samples[i];
          }
          const rms = Math.sqrt(sum / samples.length);
          setAudioLevel(Math.min(1, rms * 6));

          if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
            const base64 = pcmFloat32ToBase64(samples);
            wsRef.current.send(JSON.stringify({ type: 'audio', data: base64 }));
          }
        };

        mediaSource.connect(processor);
        processor.connect(audioCtx.destination);

        timerRef.current = window.setInterval(() => {
          setElapsedSec((prev) => prev + 1);
        }, 1000);
      };
    } catch (err) {
      stopAllStreams();
      setErrorMessage(
        err instanceof Error ? err.message : 'Tidak dapat mengakses perangkat audio.'
      );
    }
  };

  const handlePrimaryToggle = () => {
    if (isRecording || isConnecting) {
      stopAllStreams();
      setStatusNotice('Perekaman dihentikan.');
      return;
    }
    if (source === 'demo') {
      startDemoSimulation();
    } else if (source === 'upload') {
      fileInputRef.current?.click();
    } else {
      void startLiveAudioCapture(source);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMessage(null);
    setStatusNotice(null);
    setIsUploading(true);
    try {
      const text = await transcribeUploadedAudio(file, language);
      const parsed = parseRawTranscriptToSegments(text);
      setSegments(parsed);
      setSource('upload');
      if (!title.trim()) {
        setTitle(file.name.replace(/\.[^.]+$/, ''));
      }
      setStatusNotice(`File "${file.name}" berhasil ditranskripsikan (${parsed.length} segmen).`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal mentranskripsi file audio.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleAddManualSegment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualNote.trim()) return;
    setSegments((prev) =>
      appendTranscriptSegment(prev, {
        speaker: activeSpeaker,
        text: manualNote,
        offsetSec: elapsedSec > 0 ? elapsedSec : prev.length * 10,
      })
    );
    setManualNote('');
  };

  const handleGenerateSummary = async () => {
    const fullText = buildTranscriptText(segments);
    if (fullText.trim().length < 15) {
      setErrorMessage('Rekam atau tambahkan minimal beberapa kalimat transkrip sebelum membuat ringkasan AI.');
      return;
    }

    setErrorMessage(null);
    setIsSummarizing(true);
    try {
      const result = await summarizeTranscript({
        title: title.trim() || 'Rapat Tanpa Judul',
        transcript: fullText,
        language: language.startsWith('en') ? 'en' : 'id',
      });
      setSummary(result);
      setStatusNotice('Ringkasan AI berhasil dibuat dari transkrip percakapan.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal merangkum percakapan dengan AI.');
    } finally {
      setIsSummarizing(false);
    }
  };

  const handleSave = async () => {
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setErrorMessage('Masukkan judul rapat terlebih dahulu sebelum menyimpan ke riwayat.');
      return;
    }
    if (segments.length === 0) {
      setErrorMessage('Belum ada teks transkrip untuk disimpan.');
      return;
    }

    setErrorMessage(null);
    setIsSaving(true);
    try {
      const tags = tagsInput
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      await onSaveMeeting({
        title: cleanTitle,
        source,
        language,
        durationSec: Math.max(elapsedSec, segments.length * 12),
        segments,
        tags,
        summary: summary ?? undefined,
      });
      setStatusNotice(
        isCloudMode
          ? `Rapat "${cleanTitle}" tersimpan ke database organisasi ${tenantName}.`
          : `Rapat "${cleanTitle}" tersimpan ke riwayat organisasi ${tenantName}.`
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal menyimpan rapat.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleReset = () => {
    stopAllStreams();
    setTitle('');
    setSegments([]);
    setSummary(null);
    setElapsedSec(0);
    setErrorMessage(null);
    setStatusNotice(null);
  };

  const totalWords = countWords(segments.map((s) => s.text).join(' '));

  return (
    <div className="space-y-6">
      {/* Studio Configuration & Recorder Control Panel */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-end gap-4">
          <div className="flex-1 min-w-0">
            <label htmlFor="meeting-title-input" className="block text-xs font-medium text-slate-600 mb-1.5">
              Judul Percakapan / Rapat Zoom
            </label>
            <input
              id="meeting-title-input"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={160}
              placeholder="Contoh: Weekly Sprint Sync Tim Produk Q4"
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
            />
          </div>

          <div className="w-full md:w-44">
            <label htmlFor="meeting-lang-select" className="block text-xs font-medium text-slate-600 mb-1.5">
              Bahasa Transkripsi
            </label>
            <select
              id="meeting-lang-select"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              disabled={isRecording}
              className="w-full px-3 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
            >
              <option value="id-ID">Indonesia (id-ID)</option>
              <option value="auto">Deteksi Otomatis</option>
              <option value="en-US">Inggris (en-US)</option>
              <option value="ms-MY">Melayu (ms-MY)</option>
            </select>
          </div>

          <div className="w-full md:w-48">
            <label htmlFor="meeting-tags-input" className="block text-xs font-medium text-slate-600 mb-1.5">
              Label Topik (pisahkan koma)
            </label>
            <input
              id="meeting-tags-input"
              type="text"
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              placeholder="Zoom, Sprint, Klien"
              className="w-full px-3 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
            />
          </div>
        </div>

        {/* Source Segmented Control + Live Action Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-4 border-t border-slate-100">
          <div
            role="radiogroup"
            aria-label="Pilih sumber audio"
            className="inline-flex flex-wrap sm:flex-nowrap items-center gap-1 p-1 bg-slate-100 rounded-lg self-start"
          >
            {SOURCE_OPTIONS.map((opt) => {
              const active = source === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={isRecording}
                  onClick={() => setSource(opt.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
            {/* Live elapsed timer & audio meter */}
            <div className="flex items-center gap-2.5 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg shrink-0">
              {isRecording && (
                <span
                  aria-label="Sedang merekam"
                  className="w-2 h-2 rounded-full bg-red-600 shrink-0"
                />
              )}
              <span className="font-mono text-sm font-medium text-slate-900 tabular-nums">
                {formatDuration(elapsedSec)}
              </span>
              <div className="w-14 h-1.5 bg-slate-200 rounded-full overflow-hidden" aria-hidden="true">
                <div
                  className="h-full bg-[#0F766E] transition-transform duration-100 origin-left"
                  style={{ transform: `scaleX(${Math.max(0.05, audioLevel)})` }}
                />
              </div>
              <span className="text-xs text-slate-500 font-mono tabular-nums whitespace-nowrap">
                {totalWords} kata
              </span>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*,.mp3,.wav,.webm,.m4a,.ogg,.flac"
              onChange={handleFileUpload}
              className="hidden"
              aria-label="Unggah file audio rapat"
            />

            <button
              type="button"
              onClick={handlePrimaryToggle}
              disabled={isUploading}
              className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F766E] ${
                isRecording
                  ? 'bg-red-600 hover:bg-red-700 text-white'
                  : 'bg-[#0F766E] hover:bg-[#115E59] text-white'
              }`}
            >
              {isRecording ? (
                <>
                  <Square className="w-4 h-4 fill-current" />
                  Hentikan Transkripsi
                </>
              ) : isConnecting ? (
                'Menghubungkan...'
              ) : source === 'upload' ? (
                <>
                  <Upload className="w-4 h-4" />
                  {isUploading ? 'Mentranskripsikan...' : 'Pilih File Audio'}
                </>
              ) : source === 'demo' ? (
                <>
                  <Play className="w-4 h-4" />
                  Mulai Simulasi Rapat
                </>
              ) : source === 'meeting_audio' ? (
                <>
                  <MonitorSpeaker className="w-4 h-4" />
                  Tangkap Audio Zoom
                </>
              ) : (
                <>
                  <Mic className="w-4 h-4" />
                  Mulai Live Transcribe
                </>
              )}
            </button>

            {segments.length > 0 && !isRecording && (
              <button
                type="button"
                onClick={handleReset}
                aria-label="Bersihkan transkrip saat ini"
                className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Feedback Banners */}
        {errorMessage && (
          <div
            role="alert"
            className="px-4 py-3 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg"
          >
            {errorMessage}
          </div>
        )}
        {statusNotice && !errorMessage && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm text-slate-700 bg-slate-50 border border-slate-200 rounded-lg"
          >
            <span>{statusNotice}</span>
            {statusNotice.includes('tersimpan') && (
              <button
                type="button"
                onClick={onOpenHistory}
                className="text-xs font-semibold text-[#0F766E] hover:underline whitespace-nowrap"
              >
                Buka Riwayat Rapat
              </button>
            )}
          </div>
        )}
      </section>

      {/* Main Split Workspace: Live Transcript (left) & AI Summary (right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Live Transcript Stream */}
        <section className="xl:col-span-7 bg-white border border-slate-200 rounded-xl flex flex-col min-h-[460px]">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-slate-200">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Transkrip Percakapan Langsung</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {segments.length} segmen · {totalWords} kata · Organisasi {tenantName}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <label htmlFor="active-speaker-input" className="text-xs text-slate-500 whitespace-nowrap">
                Pembicara aktif:
              </label>
              <input
                id="active-speaker-input"
                type="text"
                value={activeSpeaker}
                onChange={(e) => setActiveSpeaker(e.target.value)}
                maxLength={60}
                className="w-36 px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:border-[#0F766E]"
              />
            </div>
          </div>

          <div
            data-testid="live-transcript-feed"
            className="flex-1 p-5 space-y-4 overflow-y-auto max-h-[460px]"
          >
            {segments.length === 0 && !interimText ? (
              <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center px-6 py-10">
                <FileAudio className="w-8 h-8 text-slate-300 mb-3" />
                <p className="text-sm font-medium text-slate-700">Belum ada transkrip percakapan</p>
                <p className="text-xs text-slate-500 max-w-sm mt-1 leading-relaxed">
                  Tekan <strong>Mulai Live Transcribe</strong> untuk merekam mikrofon, pilih tab <strong>Audio Zoom</strong> atau <strong>Unggah Audio</strong>, atau pilih <strong>Simulasi</strong> untuk uji cepat.
                </p>
              </div>
            ) : (
              <>
                {segments.map((seg) => (
                  <div key={seg.id} className="grid grid-cols-[54px_1fr] gap-3 items-baseline pb-3 border-b border-slate-100 last:border-0">
                    <span className="font-mono text-xs text-slate-400 tabular-nums">
                      {seg.timestampLabel}
                    </span>
                    <div className="min-w-0">
                      <span className="text-xs font-semibold text-slate-800 mr-2">{seg.speaker}</span>
                      <p className="text-sm text-slate-700 leading-relaxed mt-0.5">{seg.text}</p>
                    </div>
                  </div>
                ))}
                {interimText && (
                  <div className="grid grid-cols-[54px_1fr] gap-3 items-baseline opacity-70">
                    <span className="font-mono text-xs text-[#0F766E] tabular-nums">
                      {formatDuration(elapsedSec)}
                    </span>
                    <p className="text-sm italic text-slate-600">{interimText}</p>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Quick Note / Manual Speaker Line Composer */}
          <form
            onSubmit={handleAddManualSegment}
            className="p-4 border-t border-slate-200 flex items-center gap-2 bg-slate-50/70 rounded-b-xl"
          >
            <input
              type="text"
              value={manualNote}
              onChange={(e) => setManualNote(e.target.value)}
              placeholder="Tambah atau ketik kutipan percakapan secara manual..."
              aria-label="Tambah baris transkrip manual"
              className="flex-1 px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0F766E]"
            />
            <button
              type="submit"
              disabled={!manualNote.trim()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap disabled:opacity-40"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah Baris
            </button>
          </form>
        </section>

        {/* AI Summary & Save Panel */}
        <section className="xl:col-span-5 bg-white border border-slate-200 rounded-xl flex flex-col min-h-[460px]">
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 border-b border-slate-200">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Ringkasan AI &amp; Tindak Lanjut</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Ekstraksi otomatis keputusan dan daftar tugas rapat
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleGenerateSummary}
                disabled={isSummarizing || segments.length === 0}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap disabled:opacity-40"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {isSummarizing ? 'Merangkum...' : 'Ringkas dengan AI'}
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={isSaving || segments.length === 0}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg transition-colors whitespace-nowrap disabled:opacity-40"
              >
                <Save className="w-3.5 h-3.5" />
                {isSaving ? 'Menyimpan...' : 'Simpan ke Riwayat'}
              </button>
            </div>
          </div>

          <div className="flex-1 p-5 space-y-5 overflow-y-auto max-h-[520px]">
            {isSummarizing ? (
              <div className="space-y-4 animate-pulse" aria-busy="true">
                <div className="h-4 bg-slate-200 rounded w-1/3" />
                <div className="space-y-2">
                  <div className="h-3 bg-slate-100 rounded w-full" />
                  <div className="h-3 bg-slate-100 rounded w-5/6" />
                  <div className="h-3 bg-slate-100 rounded w-4/6" />
                </div>
                <div className="h-4 bg-slate-200 rounded w-1/4 pt-2" />
                <div className="space-y-2">
                  <div className="h-3 bg-slate-100 rounded w-full" />
                  <div className="h-3 bg-slate-100 rounded w-3/4" />
                </div>
              </div>
            ) : !summary ? (
              <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center px-6 py-10">
                <FileText className="w-8 h-8 text-slate-300 mb-3" />
                <p className="text-sm font-medium text-slate-700">Ringkasan AI siap dibuat</p>
                <p className="text-xs text-slate-500 max-w-xs mt-1 leading-relaxed">
                  Setelah transkrip percakapan tersedia, tekan <strong>Ringkas dengan AI</strong> untuk mengekstrak ringkasan eksekutif, keputusan, dan action items secara otomatis.
                </p>
              </div>
            ) : (
              <div data-testid="studio-ai-summary" className="space-y-5">
                <div>
                  <p className="text-xs text-slate-500 mb-1">
                    {summary.meetingType}
                    {summary.topics.length > 0 ? ` · ${summary.topics.join(' / ')}` : ''}
                  </p>
                  <h3 className="text-sm font-semibold text-slate-900 mb-1.5">Ringkasan Eksekutif</h3>
                  <p className="text-sm text-slate-700 leading-relaxed">{summary.executiveSummary}</p>
                </div>

                {summary.keyPoints.length > 0 && (
                  <div className="pt-4 border-t border-slate-100">
                    <h3 className="text-sm font-semibold text-slate-900 mb-2">Poin Utama Diskusi</h3>
                    <ul className="space-y-1.5 text-sm text-slate-700 list-disc pl-4">
                      {summary.keyPoints.map((point, idx) => (
                        <li key={idx} className="leading-relaxed">
                          {point}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {summary.decisions.length > 0 && (
                  <div className="pt-4 border-t border-slate-100">
                    <h3 className="text-sm font-semibold text-slate-900 mb-2">Keputusan Rapat</h3>
                    <ul className="space-y-1.5 text-sm text-slate-700 list-disc pl-4">
                      {summary.decisions.map((decision, idx) => (
                        <li key={idx} className="leading-relaxed">
                          {decision}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {summary.actionItems.length > 0 && (
                  <div className="pt-4 border-t border-slate-100">
                    <h3 className="text-sm font-semibold text-slate-900 mb-2">Daftar Tugas (Action Items)</h3>
                    <ul className="space-y-2.5">
                      {summary.actionItems.map((item) => (
                        <li key={item.id} className="flex items-start gap-2.5 text-sm">
                          <CheckSquare className="w-4 h-4 text-[#0F766E] mt-0.5 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-slate-800 font-medium">{item.task}</p>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {item.owner} · {item.deadline}
                            </p>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
