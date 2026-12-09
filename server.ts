import 'dotenv/config';
import http from 'http';
import path from 'path';
import express from 'express';
import multer from 'multer';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI, LiveServerMessage, Modality, Type } from '@google/genai';

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Shared server-side Gemini clients (API key stays strictly on server)
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const ALLOWED_AUDIO_MIME_TYPES = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/wave',
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/aac',
  'audio/flac',
]);

const ALLOWED_LANGUAGES = new Set(['auto', 'id-ID', 'en-US', 'en-GB', 'ms-MY', 'ja-JP']);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 25 * 1024 * 1024, // 25 MB max audio file
  },
});

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return {
      status: 403,
      message: 'Konfigurasi Gemini API key tidak valid atau belum memiliki izin. Periksa pengaturan Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'Kuota Gemini API tercapai sementara. Coba lagi beberapa saat.',
    };
  }
  if (!process.env.GEMINI_API_KEY) {
    return {
      status: 503,
      message: 'GEMINI_API_KEY belum terkonfigurasi di server.',
    };
  }
  return {
    status: 500,
    message: raw || 'Terjadi kesalahan saat memproses permintaan AI.',
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // ── Health endpoint ─────────────────────────────────────────────────────
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // ── Pre-recorded audio transcription (gemini-3.5-transcribe) ────────────
  app.post('/api/transcribe-audio', upload.single('audio'), async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        return res.status(503).json({ error: 'GEMINI_API_KEY belum dikonfigurasi di server.' });
      }
      const file = req.file;
      if (!file) {
        return res.status(400).json({ error: 'File audio tidak ditemukan.' });
      }

      const normalizedMime = file.mimetype.split(';')[0].trim().toLowerCase();
      if (!ALLOWED_AUDIO_MIME_TYPES.has(normalizedMime)) {
        return res.status(400).json({
          error: 'Format audio tidak didukung. Gunakan MP3, WAV, WebM, M4A, OGG, atau FLAC.',
        });
      }

      const language = typeof req.body?.language === 'string' && ALLOWED_LANGUAGES.has(req.body.language)
        ? req.body.language
        : 'auto';

      const base64Audio = file.buffer.toString('base64');
      const prompt =
        language === 'auto'
          ? 'Transkripsikan rekaman rapat atau percakapan ini secara akurat dan rapi dalam bahasa aslinya. Pisahkan setiap pergantian pembicara atau jeda topik dalam baris baru dengan format "Pembicara N: teks".'
          : `Transkripsikan rekaman rapat atau percakapan ini secara akurat dalam bahasa (${language}). Pisahkan setiap pergantian pembicara dalam baris baru dengan format "Pembicara N: teks".`;

      const response = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: normalizedMime,
                data: base64Audio,
              },
            },
            { text: prompt },
          ],
        },
      });

      const transcript = (response.text ?? '').trim();
      if (!transcript) {
        return res.status(422).json({ error: 'Tidak ada suara percakapan yang terdeteksi pada rekaman.' });
      }

      return res.json({ transcript, language });
    } catch (err) {
      console.error('Audio transcription failed:', err);
      const formatted = formatGeminiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // ── Meeting AI Summarization (gemini-4-hydrogen) ────────────────────────
  app.post('/api/summarize', async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        return res.status(503).json({ error: 'GEMINI_API_KEY belum dikonfigurasi di server.' });
      }

      const { transcript, title, language } = req.body ?? {};
      if (typeof transcript !== 'string' || transcript.trim().length < 15) {
        return res.status(400).json({
          error: 'Transkrip terlalu pendek untuk dirangkum (minimal 15 karakter).',
        });
      }
      if (transcript.length > 80000) {
        return res.status(400).json({
          error: 'Transkrip melebihi batas maksimal 80.000 karakter.',
        });
      }

      const safeTitle = typeof title === 'string' ? title.trim().slice(0, 160) : 'Rapat Tanpa Judul';
      const targetLang = language === 'en' ? 'English' : 'Bahasa Indonesia';

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Judul Rapat: ${safeTitle}\n\nTranskrip Percakapan:\n${transcript.trim()}`,
        config: {
          systemInstruction: `Anda adalah asisten notulensi rapat profesional untuk tim bisnis dan engineering. Buat rangkuman terstruktur yang akurat dalam ${targetLang} berdasarkan transkrip rapat yang diberikan. Jangan mengarang fakta yang tidak ada di transkrip. Ekstrak ringkasan eksekutif (2-4 kalimat padat), poin utama diskusi, keputusan yang disepakati, daftar tugas (action items) beserta penanggung jawab & tenggat jika disebut, topik utama, serta jenis rapat.`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              executiveSummary: {
                type: Type.STRING,
                description: 'Ringkasan eksekutif padat 2-4 kalimat.',
              },
              meetingType: {
                type: Type.STRING,
                description: 'Kategori rapat, misalnya Sprint Planning, Diskusi Produk, Review Klien, Sync Tim.',
              },
              keyPoints: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Daftar 3-8 poin pembahasan utama.',
              },
              decisions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Daftar keputusan yang disepakati dalam rapat.',
              },
              actionItems: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    task: { type: Type.STRING },
                    owner: { type: Type.STRING },
                    deadline: { type: Type.STRING },
                    done: { type: Type.BOOLEAN },
                  },
                  required: ['id', 'task', 'owner', 'deadline', 'done'],
                },
                description: 'Daftar tindak lanjut dan penanggung jawabnya.',
              },
              topics: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Maksimal 6 kata kunci topik.',
              },
            },
            required: ['executiveSummary', 'meetingType', 'keyPoints', 'decisions', 'actionItems', 'topics'],
          },
        },
      });

      const rawJson = (response.text ?? '').trim();
      const parsed = JSON.parse(rawJson);

      // Normalize and enforce blueprint bounds
      const summary = {
        executiveSummary: String(parsed.executiveSummary || '').slice(0, 4000),
        meetingType: String(parsed.meetingType || 'Rapat Umum').slice(0, 80),
        keyPoints: Array.isArray(parsed.keyPoints)
          ? parsed.keyPoints.slice(0, 20).map((item: unknown) => String(item).slice(0, 400))
          : [],
        decisions: Array.isArray(parsed.decisions)
          ? parsed.decisions.slice(0, 20).map((item: unknown) => String(item).slice(0, 400))
          : [],
        actionItems: Array.isArray(parsed.actionItems)
          ? parsed.actionItems.slice(0, 30).map((item: Record<string, unknown>, idx: number) => ({
              id: String(item.id || `act-${idx + 1}`).slice(0, 40),
              task: String(item.task || '').slice(0, 300),
              owner: String(item.owner || 'Tim').slice(0, 80),
              deadline: String(item.deadline || 'Belum ditentukan').slice(0, 60),
              done: Boolean(item.done),
            }))
          : [],
        topics: Array.isArray(parsed.topics)
          ? parsed.topics.slice(0, 12).map((item: unknown) => String(item).slice(0, 60))
          : [],
      };

      return res.json({ summary });
    } catch (err) {
      console.error('Summarization failed:', err);
      const formatted = formatGeminiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // ── Vite Dev Middleware or Static Production Build ──────────────────────
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const server = http.createServer(app);

  // ── WebSocket Bridge for Gemini Live Transcription ──────────────────────
  const wss = new WebSocketServer({ server, path: '/api/live-transcribe' });

  wss.on('connection', async (clientWs: WebSocket, req) => {
    const sendJson = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    if (!process.env.GEMINI_API_KEY) {
      sendJson({ type: 'error', message: 'GEMINI_API_KEY belum terkonfigurasi di server.' });
      clientWs.close();
      return;
    }

    const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const rawLang = reqUrl.searchParams.get('lang') || 'auto';
    const lang = ALLOWED_LANGUAGES.has(rawLang) ? rawLang : 'auto';

    let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    let isClosed = false;

    try {
      session = await liveAi.live.connect({
        model: 'gemini-3.5-transcribe-live',
        config: {
          responseModalities: [Modality.TEXT],
          inputAudioTranscription: {
            languageCodes: lang === 'auto' ? [] : [lang],
          },
        },
        callbacks: {
          onopen: () => {
            sendJson({ type: 'ready', model: 'gemini-3.5-transcribe-live', lang });
          },
          onmessage: (message: LiveServerMessage) => {
            const content = message.serverContent;
            if (content?.interimInputTranscription?.text) {
              sendJson({
                type: 'interim',
                text: content.interimInputTranscription.text,
              });
            }
            if (content?.inputTranscription?.text) {
              sendJson({
                type: 'final',
                text: content.inputTranscription.text,
              });
            }
          },
          onerror: (err: unknown) => {
            console.error('Gemini Live transcription error:', err);
            sendJson({
              type: 'error',
              message: err instanceof Error ? err.message : 'Koneksi transkripsi langsung terputus.',
            });
          },
          onclose: () => {
            if (!isClosed) {
              sendJson({ type: 'closed' });
            }
          },
        },
      });
    } catch (err) {
      console.error('Failed to connect to Gemini Live transcription:', err);
      const formatted = formatGeminiError(err);
      sendJson({ type: 'error', message: formatted.message });
      clientWs.close();
      return;
    }

    clientWs.on('message', (raw) => {
      if (!session || isClosed) return;
      try {
        const msg = JSON.parse(raw.toString());
        if (msg?.type === 'audio' && typeof msg.data === 'string' && msg.data.length > 0 && msg.data.length < 300000) {
          session.sendRealtimeInput({
            audio: {
              data: msg.data,
              mimeType: 'audio/pcm;rate=16000',
            },
          });
        }
      } catch {
        // Ignore malformed packets
      }
    });

    const cleanup = () => {
      if (isClosed) return;
      isClosed = true;
      try {
        session?.close();
      } catch {
        // Ignore close errors
      }
      session = null;
    };

    clientWs.on('close', cleanup);
    clientWs.on('error', cleanup);
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`SuaraNote server running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
