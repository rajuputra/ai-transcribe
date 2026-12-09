import React, { useMemo, useState } from 'react';
import {
  Check,
  Download,
  FileText,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { summarizeTranscript } from '../services/aiService';
import type { MeetingRecord, MeetingSource, MeetingSummary, TenantRole } from '../types/meeting';
import { canDeleteMeeting, computeWorkspaceStats, filterMeetings } from '../utils/tenant';
import { exportMeetingToMarkdown, formatDuration } from '../utils/transcript';

interface HistoryViewProps {
  tenantName: string;
  currentUserId: string;
  currentRole: TenantRole;
  meetings: MeetingRecord[];
  loading: boolean;
  onUpdateMeetingSummary: (meetingId: string, summary: MeetingSummary) => Promise<void>;
  onDeleteMeeting: (meetingId: string) => Promise<void>;
  onStartNewRecording: () => void;
}

const SOURCE_LABELS: Record<MeetingSource, string> = {
  microphone: 'Mikrofon',
  meeting_audio: 'Audio Zoom/Tab',
  upload: 'Unggah Audio',
  demo: 'Simulasi',
};

export function HistoryView({
  tenantName,
  currentUserId,
  currentRole,
  meetings,
  loading,
  onUpdateMeetingSummary,
  onDeleteMeeting,
  onStartNewRecording,
}: HistoryViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<MeetingSource | 'all'>('all');
  const [hasSummaryOnly, setHasSummaryOnly] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(meetings[0]?.id ?? null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [summarizingId, setSummarizingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const stats = useMemo(() => computeWorkspaceStats(meetings), [meetings]);

  const filteredMeetings = useMemo(
    () =>
      filterMeetings(meetings, {
        query: searchQuery,
        source: sourceFilter,
        hasSummaryOnly,
      }),
    [meetings, searchQuery, sourceFilter, hasSummaryOnly]
  );

  const selectedMeeting =
    filteredMeetings.find((m) => m.id === selectedId) ?? filteredMeetings[0] ?? null;

  const handleToggleActionItem = async (meeting: MeetingRecord, actionId: string) => {
    if (!meeting.summary) return;
    setErrorMsg(null);
    const updatedSummary: MeetingSummary = {
      ...meeting.summary,
      actionItems: meeting.summary.actionItems.map((item) =>
        item.id === actionId ? { ...item, done: !item.done } : item
      ),
    };
    try {
      await onUpdateMeetingSummary(meeting.id, updatedSummary);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memperbarui status tugas.');
    }
  };

  const handleSummarizeExisting = async (meeting: MeetingRecord) => {
    setErrorMsg(null);
    setSummarizingId(meeting.id);
    try {
      const summary = await summarizeTranscript({
        title: meeting.title,
        transcript: meeting.transcriptText,
        language: meeting.language.startsWith('en') ? 'en' : 'id',
      });
      await onUpdateMeetingSummary(meeting.id, summary);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal merangkum rapat.');
    } finally {
      setSummarizingId(null);
    }
  };

  const handleDownloadMarkdown = (meeting: MeetingRecord) => {
    const md = exportMeetingToMarkdown(meeting, tenantName);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${meeting.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 50) || 'notulensi'}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleConfirmDelete = async (meetingId: string) => {
    setErrorMsg(null);
    try {
      await onDeleteMeeting(meetingId);
      setConfirmDeleteId(null);
      if (selectedId === meetingId) {
        setSelectedId(null);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus riwayat rapat.');
    }
  };

  return (
    <div className="space-y-6">
      {/* 4-column flat workspace KPI strip */}
      <section
        aria-label="Ringkasan riwayat organisasi"
        className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200"
      >
        <div className="p-4 sm:p-5">
          <p className="text-xs text-slate-500">Total Rapat Tersimpan</p>
          <p className="font-display text-2xl font-semibold text-slate-900 font-mono tabular-nums mt-1">
            {stats.totalMeetings}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs text-slate-500">Total Durasi Transkrip</p>
          <p className="font-display text-2xl font-semibold text-slate-900 font-mono tabular-nums mt-1">
            {formatDuration(stats.totalDurationSec)}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs text-slate-500">Dirangkum AI</p>
          <p className="font-display text-2xl font-semibold text-slate-900 font-mono tabular-nums mt-1">
            {stats.summarizedCount}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs text-slate-500">Tugas Belum Selesai</p>
          <p className="font-display text-2xl font-semibold text-slate-900 font-mono tabular-nums mt-1">
            {stats.openActionItems}
          </p>
        </div>
      </section>

      {/* Search & Filter Toolbar */}
      <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari judul rapat, transkrip, atau topik..."
            aria-label="Cari riwayat rapat"
            className="w-full pl-10 pr-4 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
            {(['all', 'meeting_audio', 'microphone', 'upload'] as const).map((src) => (
              <button
                key={src}
                type="button"
                onClick={() => setSourceFilter(src)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  sourceFilter === src
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {src === 'all' ? 'Semua' : SOURCE_LABELS[src]}
              </button>
            ))}
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={hasSummaryOnly}
              onChange={(e) => setHasSummaryOnly(e.target.checked)}
              className="rounded border-slate-300 text-[#0F766E] focus:ring-[#0F766E]"
            />
            Hanya dengan Ringkasan AI
          </label>
        </div>
      </section>

      {errorMsg && (
        <div role="alert" className="px-4 py-3 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg">
          {errorMsg}
        </div>
      )}

      {/* Master-Detail History Layout */}
      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 animate-pulse">
          <div className="h-5 bg-slate-200 rounded w-1/4" />
          <div className="h-14 bg-slate-100 rounded" />
          <div className="h-14 bg-slate-100 rounded" />
        </div>
      ) : filteredMeetings.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <FileText className="w-9 h-9 text-slate-300 mx-auto" />
          <h2 className="text-base font-semibold text-slate-900">
            {meetings.length === 0
              ? `Belum ada riwayat rapat di ${tenantName}`
              : 'Tidak ada rapat yang sesuai pencarian'}
          </h2>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            {meetings.length === 0
              ? 'Mulai transkripsi langsung atau unggah rekaman Zoom pertama Anda agar tersimpan aman pada ruang kerja organisasi ini.'
              : 'Coba ubah kata kunci pencarian atau filter sumber audio.'}
          </p>
          {meetings.length === 0 && (
            <button
              type="button"
              onClick={onStartNewRecording}
              className="mt-2 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg transition-colors"
            >
              Mulai Rekam Rapat Pertama
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left Meeting List */}
          <div className="xl:col-span-4 bg-white border border-slate-200 rounded-xl divide-y divide-slate-200 overflow-hidden">
            {filteredMeetings.map((meeting) => {
              const active = selectedMeeting?.id === meeting.id;
              return (
                <button
                  key={meeting.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(meeting.id);
                    setConfirmDeleteId(null);
                  }}
                  className={`w-full text-left p-4 transition-colors focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#0F766E] ${
                    active ? 'bg-[#0F766E]/8' : 'hover:bg-slate-50'
                  }`}
                >
                  <p className={`text-sm font-semibold leading-snug ${active ? 'text-[#0F766E]' : 'text-slate-900'}`}>
                    {meeting.title}
                  </p>
                  <p className="text-xs text-slate-500 mt-1.5 font-mono tabular-nums">
                    {new Date(meeting.createdAtIso).toLocaleDateString('id-ID', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}{' '}
                    · {formatDuration(meeting.durationSec)} · {SOURCE_LABELS[meeting.source]}
                  </p>
                  <p className="text-xs text-slate-600 mt-2 line-clamp-2 leading-relaxed">
                    {meeting.summary?.executiveSummary || meeting.transcriptText}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Right Meeting Detail View */}
          {selectedMeeting && (
            <article className="xl:col-span-8 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-slate-200">
                <div className="min-w-0">
                  <h2 className="text-xl font-semibold text-slate-900">{selectedMeeting.title}</h2>
                  <p className="text-xs text-slate-500 mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span>Oleh {selectedMeeting.authorName}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {new Date(selectedMeeting.createdAtIso).toLocaleString('id-ID')}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{formatDuration(selectedMeeting.durationSec)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{selectedMeeting.wordCount} kata</span>
                    {selectedMeeting.tags.length > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{selectedMeeting.tags.join(' / ')}</span>
                      </>
                    )}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleDownloadMarkdown(selectedMeeting)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Ekspor .md
                  </button>

                  {canDeleteMeeting(currentRole, selectedMeeting.authorId, currentUserId) && (
                    confirmDeleteId === selectedMeeting.id ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleConfirmDelete(selectedMeeting.id)}
                          className="px-3 py-2 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg whitespace-nowrap"
                        >
                          Ya, Hapus
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
                        >
                          Batal
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(selectedMeeting.id)}
                        aria-label={`Hapus rapat ${selectedMeeting.title}`}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 bg-white border border-slate-200 hover:bg-red-50 rounded-lg transition-colors whitespace-nowrap"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Hapus
                      </button>
                    )
                  )}
                </div>
              </div>

              {/* AI Summary Block */}
              {selectedMeeting.summary ? (
                <div className="space-y-5">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">Ringkasan Eksekutif</h3>
                    <p className="text-sm text-slate-700 leading-relaxed mt-1.5">
                      {selectedMeeting.summary.executiveSummary}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-slate-100">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 mb-2">Poin Utama</h3>
                      <ul className="space-y-1.5 text-sm text-slate-700 list-disc pl-4">
                        {selectedMeeting.summary.keyPoints.map((pt, i) => (
                          <li key={i}>{pt}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 mb-2">Keputusan Rapat</h3>
                      {selectedMeeting.summary.decisions.length > 0 ? (
                        <ul className="space-y-1.5 text-sm text-slate-700 list-disc pl-4">
                          {selectedMeeting.summary.decisions.map((d, i) => (
                            <li key={i}>{d}</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-xs text-slate-500">Tidak ada keputusan eksplisit tercatat.</p>
                      )}
                    </div>
                  </div>

                  {selectedMeeting.summary.actionItems.length > 0 && (
                    <div className="pt-4 border-t border-slate-100">
                      <h3 className="text-sm font-semibold text-slate-900 mb-2.5">
                        Daftar Tugas (Action Items)
                      </h3>
                      <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                        {selectedMeeting.summary.actionItems.map((item) => (
                          <label
                            key={item.id}
                            className="flex items-start gap-3 p-3 cursor-pointer hover:bg-slate-50 transition-colors"
                          >
                            <input
                              type="checkbox"
                              checked={item.done}
                              onChange={() => void handleToggleActionItem(selectedMeeting, item.id)}
                              className="mt-1 rounded border-slate-300 text-[#0F766E] focus:ring-[#0F766E]"
                            />
                            <div className="flex-1 min-w-0">
                              <p
                                className={`text-sm font-medium ${
                                  item.done ? 'line-through text-slate-400' : 'text-slate-800'
                                }`}
                              >
                                {item.task}
                              </p>
                              <p className="text-xs text-slate-500 mt-0.5">
                                {item.owner} · {item.deadline}
                              </p>
                            </div>
                            {item.done && (
                              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 shrink-0">
                                <Check className="w-3.5 h-3.5" />
                                Selesai
                              </span>
                            )}
                          </label>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-slate-800">Rapat ini belum memiliki ringkasan AI</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Buat ringkasan eksekutif dan action items otomatis dari transkrip tersimpan.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={summarizingId === selectedMeeting.id}
                    onClick={() => void handleSummarizeExisting(selectedMeeting)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg whitespace-nowrap disabled:opacity-50"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {summarizingId === selectedMeeting.id ? 'Merangkum...' : 'Ringkas dengan AI'}
                  </button>
                </div>
              )}

              {/* Full Timestamped Transcript */}
              <div className="pt-5 border-t border-slate-200">
                <h3 className="text-sm font-semibold text-slate-900 mb-3">Transkrip Lengkap</h3>
                <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1">
                  {selectedMeeting.segments.length > 0 ? (
                    selectedMeeting.segments.map((seg) => (
                      <div key={seg.id} className="grid grid-cols-[54px_1fr] gap-3 items-baseline">
                        <span className="font-mono text-xs text-slate-400 tabular-nums">
                          {seg.timestampLabel}
                        </span>
                        <div>
                          <span className="text-xs font-semibold text-slate-800">{seg.speaker}</span>
                          <p className="text-sm text-slate-700 leading-relaxed mt-0.5">{seg.text}</p>
                        </div>
                      </div>
                    ))
                  ) : (
                    <pre className="text-sm text-slate-700 whitespace-pre-wrap font-sans leading-relaxed">
                      {selectedMeeting.transcriptText}
                    </pre>
                  )}
                </div>
              </div>
            </article>
          )}
        </div>
      )}
    </div>
  );
}
