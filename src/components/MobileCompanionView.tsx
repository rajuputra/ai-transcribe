import React, { useEffect, useState } from 'react';
import { Check, Copy, HardDrive, Plus, Smartphone, Trash2 } from 'lucide-react';
import { INITIAL_MOBILE_LOCAL_HISTORY } from '../data/demoData';
import { MOBILE_CODE_FILES } from '../data/mobileSnippets';
import type { MobileLocalMeeting } from '../types/meeting';
import { countWords, formatDuration } from '../utils/transcript';

const STORAGE_KEY = '@suaranote/local_history_v1';

function loadMobileSimulatorHistory(): MobileLocalMeeting[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_MOBILE_LOCAL_HISTORY;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : INITIAL_MOBILE_LOCAL_HISTORY;
  } catch {
    return INITIAL_MOBILE_LOCAL_HISTORY;
  }
}

export function MobileCompanionView() {
  const [localItems, setLocalItems] = useState<MobileLocalMeeting[]>(() => loadMobileSimulatorHistory());
  const [noteTitle, setNoteTitle] = useState('');
  const [noteTranscript, setNoteTranscript] = useState('');
  const [activeFileId, setActiveFileId] = useState(MOBILE_CODE_FILES[0].id);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(localItems));
    } catch {
      // ignore storage quota errors
    }
  }, [localItems]);

  const activeFile =
    MOBILE_CODE_FILES.find((f) => f.id === activeFileId) ?? MOBILE_CODE_FILES[0];

  const totalBytes = localItems.reduce((acc, item) => acc + item.sizeBytes, 0);

  const handleSaveMobileNote = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = noteTitle.trim();
    const cleanText = noteTranscript.trim();
    if (!cleanTitle || !cleanText) return;

    const id = `rn_local_${Date.now().toString(36)}`;
    const newItem: MobileLocalMeeting = {
      id,
      title: cleanTitle.slice(0, 120),
      deviceStorageKey: `@suaranote/meetings/${id}`,
      savedAtIso: new Date().toISOString(),
      durationSec: Math.max(30, countWords(cleanText) * 2),
      wordCount: countWords(cleanText),
      transcriptText: cleanText,
      sizeBytes: new Blob([cleanTitle + cleanText]).size + 256,
    };

    setLocalItems((prev) => [newItem, ...prev]);
    setNoteTitle('');
    setNoteTranscript('');
  };

  const handleDeleteLocal = (id: string) => {
    setLocalItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(activeFile.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Interactive React Native Local Phone Storage Simulator */}
        <section className="xl:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Penyimpanan Lokal HP (React Native)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Simulasi AsyncStorage &amp; berkas offline pada perangkat seluler
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-xs font-mono text-slate-600 tabular-nums shrink-0">
              <HardDrive className="w-4 h-4 text-[#0F766E]" />
              <span>{(totalBytes / 1024).toFixed(1)} KB</span>
            </div>
          </div>

          <form onSubmit={handleSaveMobileNote} className="p-5 border-b border-slate-200 space-y-3 bg-slate-50/60">
            <div>
              <label htmlFor="rn-title-input" className="block text-xs font-medium text-slate-600 mb-1">
                Judul Catatan Mobile
              </label>
              <input
                id="rn-title-input"
                type="text"
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder="Contoh: Wawancara Klien Lapangan"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-[#0F766E]"
              />
            </div>
            <div>
              <label htmlFor="rn-transcript-input" className="block text-xs font-medium text-slate-600 mb-1">
                Transkrip Percakapan
              </label>
              <textarea
                id="rn-transcript-input"
                rows={3}
                value={noteTranscript}
                onChange={(e) => setNoteTranscript(e.target.value)}
                placeholder="Tulis atau tempel hasil transkripsi untuk disimpan ke penyimpanan perangkat..."
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-[#0F766E] resize-none"
              />
            </div>
            <button
              type="submit"
              disabled={!noteTitle.trim() || !noteTranscript.trim()}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg transition-colors disabled:opacity-40"
            >
              <Plus className="w-3.5 h-3.5" />
              Simpan ke Penyimpanan Perangkat
            </button>
          </form>

          <div className="divide-y divide-slate-200 max-h-[380px] overflow-y-auto">
            {localItems.length === 0 ? (
              <div className="p-8 text-center">
                <Smartphone className="w-7 h-7 text-slate-300 mx-auto mb-2" />
                <p className="text-xs text-slate-500">Belum ada riwayat tersimpan di perangkat.</p>
              </div>
            ) : (
              localItems.map((item) => (
                <div key={item.id} className="p-4 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                    <button
                      type="button"
                      onClick={() => handleDeleteLocal(item.id)}
                      aria-label={`Hapus catatan lokal ${item.title}`}
                      className="text-slate-400 hover:text-red-600 p-1 rounded"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-xs font-mono text-slate-500 tabular-nums">
                    {item.deviceStorageKey} · {formatDuration(item.durationSec)} · {(item.sizeBytes / 1024).toFixed(1)} KB
                  </p>
                  <p className="text-xs text-slate-600 leading-relaxed line-clamp-3">
                    {item.summary?.executiveSummary || item.transcriptText}
                  </p>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Right: Repository Source Files (React Native Expo + PostgreSQL Multi-Tenant Reference) */}
        <section className="xl:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Kode Klien React Native &amp; Skema Multi-Tenant
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Tersedia langsung di folder <span className="font-mono">/mobile</span> dan{' '}
                <span className="font-mono">/db</span> proyek ini
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyCode()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Disalin' : 'Salin Kode'}
            </button>
          </div>

          {/* File Selector Tabs */}
          <div className="px-5 pt-3 border-b border-slate-200 flex items-center gap-1 overflow-x-auto bg-slate-50">
            {MOBILE_CODE_FILES.map((file) => {
              const active = file.id === activeFile.id;
              const shortName = file.filename.split('/').pop() || file.filename;
              return (
                <button
                  key={file.id}
                  type="button"
                  onClick={() => setActiveFileId(file.id)}
                  className={`px-3 py-2 text-xs font-mono border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-[#0F766E] text-[#0F766E] font-medium bg-white rounded-t-md'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {shortName}
                </button>
              );
            })}
          </div>

          <div className="p-5 space-y-3">
            <p className="text-xs text-slate-600">
              <span className="font-mono font-medium text-slate-800">{activeFile.filename}</span>
              <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
              <span>{activeFile.purpose}</span>
            </p>
            <pre className="p-4 bg-[#0F172A] text-slate-100 text-xs font-mono leading-relaxed rounded-lg overflow-x-auto">
              <code>{activeFile.code}</code>
            </pre>
          </div>
        </section>
      </div>
    </div>
  );
}
