import type { MeetingRecord, MobileLocalMeeting, TenantMember, TenantWorkspace } from '../types/meeting';

export const DEMO_USER = {
  uid: 'demo_user_local',
  displayName: 'Raju Putra (Mode Demo)',
  email: 'demo@suaranote.id',
};

export const INITIAL_DEMO_TENANTS: TenantWorkspace[] = [
  {
    id: 'tenant_nusantara_digital',
    name: 'PT Nusantara Digital',
    slug: 'pt-nusantara-digital',
    plan: 'team',
    ownerId: DEMO_USER.uid,
    role: 'owner',
    createdAtIso: '2026-11-15T08:00:00.000Z',
  },
  {
    id: 'tenant_studio_karya',
    name: 'Studio Karya Produk',
    slug: 'studio-karya-produk',
    plan: 'starter',
    ownerId: DEMO_USER.uid,
    role: 'owner',
    createdAtIso: '2026-11-28T10:30:00.000Z',
  },
];

export const INITIAL_DEMO_MEMBERS: Record<string, TenantMember[]> = {
  tenant_nusantara_digital: [
    {
      uid: DEMO_USER.uid,
      tenantId: 'tenant_nusantara_digital',
      displayName: 'Raju Putra',
      role: 'owner',
      joinedAtIso: '2026-11-15T08:00:00.000Z',
    },
    {
      uid: 'member_nadia_pm',
      tenantId: 'tenant_nusantara_digital',
      displayName: 'Nadia Kusuma (Product Manager)',
      role: 'admin',
      joinedAtIso: '2026-11-16T09:15:00.000Z',
    },
    {
      uid: 'member_dimas_eng',
      tenantId: 'tenant_nusantara_digital',
      displayName: 'Dimas Pratama (Mobile Lead)',
      role: 'member',
      joinedAtIso: '2026-11-18T11:00:00.000Z',
    },
  ],
  tenant_studio_karya: [
    {
      uid: DEMO_USER.uid,
      tenantId: 'tenant_studio_karya',
      displayName: 'Raju Putra',
      role: 'owner',
      joinedAtIso: '2026-11-28T10:30:00.000Z',
    },
  ],
};

export const INITIAL_DEMO_MEETINGS: MeetingRecord[] = [
  {
    id: 'meet_zoom_q4_arch',
    tenantId: 'tenant_nusantara_digital',
    authorId: DEMO_USER.uid,
    authorName: 'Raju Putra',
    title: 'Zoom Sync: Arsitektur Multi-Tenant & Aplikasi React Native',
    source: 'meeting_audio',
    language: 'id-ID',
    status: 'completed',
    durationSec: 1640,
    wordCount: 94,
    transcriptText:
      '[00:00] Nadia Kusuma: Selamat pagi tim, hari ini kita finalisasi alur transkripsi langsung untuk klien enterprise.\n[00:18] Dimas Pratama: Untuk aplikasi mobile React Native, hasil transkrip dan ringkasan AI sudah tersimpan otomatis di penyimpanan lokal HP memakai AsyncStorage agar tetap bisa dibaca saat offline.\n[00:44] Raju Putra: Bagus, untuk versi web setiap organisasi dipisahkan berdasarkan tenant ID dengan autentikasi akun terverifikasi sehingga riwayat rapat tidak pernah tercampur.\n[01:12] Nadia Kusuma: Oke, kita targetkan uji coba internal hari Kamis dan sertakan ekspor notulensi Markdown.',
    segments: [
      {
        id: 'seg-1',
        speaker: 'Nadia Kusuma',
        text: 'Selamat pagi tim, hari ini kita finalisasi alur transkripsi langsung untuk klien enterprise.',
        offsetSec: 0,
        timestampLabel: '00:00',
      },
      {
        id: 'seg-2',
        speaker: 'Dimas Pratama',
        text: 'Untuk aplikasi mobile React Native, hasil transkrip dan ringkasan AI sudah tersimpan otomatis di penyimpanan lokal HP memakai AsyncStorage agar tetap bisa dibaca saat offline.',
        offsetSec: 18,
        timestampLabel: '00:18',
      },
      {
        id: 'seg-3',
        speaker: 'Raju Putra',
        text: 'Bagus, untuk versi web setiap organisasi dipisahkan berdasarkan tenant ID dengan autentikasi akun terverifikasi sehingga riwayat rapat tidak pernah tercampur.',
        offsetSec: 44,
        timestampLabel: '00:44',
      },
      {
        id: 'seg-4',
        speaker: 'Nadia Kusuma',
        text: 'Oke, kita targetkan uji coba internal hari Kamis dan sertakan ekspor notulensi Markdown.',
        offsetSec: 72,
        timestampLabel: '01:12',
      },
    ],
    summary: {
      executiveSummary:
        'Tim menyepakati pemisahan strategi penyimpanan antara mobile dan web: aplikasi React Native menyimpan riwayat transkrip dan ringkasan ke penyimpanan lokal perangkat untuk akses offline, sedangkan portal web menerapkan isolasi multi-tenant dengan autentikasi terverifikasi.',
      meetingType: 'Architecture Sync (Zoom)',
      keyPoints: [
        'Aplikasi React Native menyimpan riwayat rapat langsung ke AsyncStorage dan sistem berkas perangkat.',
        'Portal web memisahkan riwayat rapat per organisasi (tenant) dengan kontrol akses berbasis peran.',
        'Fitur ekspor notulensi Markdown diperlukan untuk dibagikan ke pemangku kepentingan.',
      ],
      decisions: [
        'Uji coba internal dijadwalkan hari Kamis minggu ini.',
        'Isolasi data antar-organisasi diterapkan secara ketat pada level aturan keamanan database.',
      ],
      actionItems: [
        {
          id: 'act-1',
          task: 'Finalisasi modul penyimpanan lokal AsyncStorage di React Native',
          owner: 'Dimas Pratama',
          deadline: 'Rabu, 17:00 WIB',
          done: true,
        },
        {
          id: 'act-2',
          task: 'Audit isolasi akses antar-tenant pada riwayat rapat web',
          owner: 'Raju Putra',
          deadline: 'Kamis, 10:00 WIB',
          done: false,
        },
        {
          id: 'act-3',
          task: 'Siapkan skenario uji coba Zoom meeting berdurasi 30 menit',
          owner: 'Nadia Kusuma',
          deadline: 'Kamis, 13:00 WIB',
          done: false,
        },
      ],
      topics: ['Multi-Tenant', 'React Native', 'Zoom Transcribe', 'Keamanan'],
    },
    tags: ['Zoom', 'Arsitektur', 'Mobile'],
    createdAtIso: '2026-12-07T09:30:00.000Z',
    updatedAtIso: '2026-12-07T10:05:00.000Z',
  },
  {
    id: 'meet_client_onboarding',
    tenantId: 'tenant_nusantara_digital',
    authorId: 'member_nadia_pm',
    authorName: 'Nadia Kusuma (Product Manager)',
    title: 'Kickoff Klien: PT Sinar Logistik',
    source: 'microphone',
    language: 'id-ID',
    status: 'completed',
    durationSec: 920,
    wordCount: 54,
    transcriptText:
      '[00:00] Nadia Kusuma: Terima kasih tim Sinar Logistik sudah hadir. Kebutuhan utamanya adalah merangkum rapat operasional harian di gudang.\n[00:25] Hendra (Klien): Betul, kepala cabang sering rapat lewat HP jadi penyimpanan lokal tanpa sinyal sangat membantu.',
    segments: [
      {
        id: 'seg-c1',
        speaker: 'Nadia Kusuma',
        text: 'Terima kasih tim Sinar Logistik sudah hadir. Kebutuhan utamanya adalah merangkum rapat operasional harian di gudang.',
        offsetSec: 0,
        timestampLabel: '00:00',
      },
      {
        id: 'seg-c2',
        speaker: 'Hendra (Klien)',
        text: 'Betul, kepala cabang sering rapat lewat HP jadi penyimpanan lokal tanpa sinyal sangat membantu.',
        offsetSec: 25,
        timestampLabel: '00:25',
      },
    ],
    summary: {
      executiveSummary:
        'PT Sinar Logistik membutuhkan transkripsi dan ringkasan rapat operasional harian untuk kepala cabang, dengan prioritas kemampuan simpan lokal di perangkat mobile saat koneksi terbatas.',
      meetingType: 'Client Kickoff',
      keyPoints: [
        'Rapat operasional harian dilakukan di area gudang dengan konektivitas bervariasi.',
        'Kantor pusat memerlukan dasbor web terpisah per cabang/tenant.',
      ],
      decisions: ['Pilot dimulai untuk 3 cabang utama selama 2 minggu.'],
      actionItems: [
        {
          id: 'act-c1',
          task: 'Buat workspace tenant khusus PT Sinar Logistik',
          owner: 'Raju Putra',
          deadline: 'Jumat',
          done: false,
        },
      ],
      topics: ['Onboarding', 'Operasional', 'Offline Mobile'],
    },
    tags: ['Klien', 'Operasional'],
    createdAtIso: '2026-12-06T14:00:00.000Z',
    updatedAtIso: '2026-12-06T14:20:00.000Z',
  },
  {
    id: 'meet_studio_design',
    tenantId: 'tenant_studio_karya',
    authorId: DEMO_USER.uid,
    authorName: 'Raju Putra',
    title: 'Review Desain UI Transkripsi Real-Time',
    source: 'microphone',
    language: 'id-ID',
    status: 'draft',
    durationSec: 420,
    wordCount: 38,
    transcriptText:
      '[00:00] Raju Putra: Tampilan transkrip langsung perlu kontras tinggi dan angka waktu yang rata vertikal agar mudah dibaca saat rapat berlangsung.',
    segments: [
      {
        id: 'seg-s1',
        speaker: 'Raju Putra',
        text: 'Tampilan transkrip langsung perlu kontras tinggi dan angka waktu yang rata vertikal agar mudah dibaca saat rapat berlangsung.',
        offsetSec: 0,
        timestampLabel: '00:00',
      },
    ],
    tags: ['Desain', 'UI'],
    createdAtIso: '2026-12-05T11:15:00.000Z',
    updatedAtIso: '2026-12-05T11:25:00.000Z',
  },
];

export const LIVE_DEMO_SCRIPT = [
  {
    speaker: 'Moderator (Nadia)',
    text: 'Selamat pagi semuanya, terima kasih sudah bergabung di rapat Zoom evaluasi sprint minggu ini.',
  },
  {
    speaker: 'Backend (Raju)',
    text: 'Endpoint transkripsi langsung dan ringkasan AI sudah aktif. Latency rata-rata di bawah satu detik dan semua kunci API aman di sisi server.',
  },
  {
    speaker: 'Mobile (Dimas)',
    text: 'Di sisi React Native, rekaman rapat dan ringkasan otomatis tersimpan ke AsyncStorage perangkat HP pengguna, jadi riwayat tetap aman meski offline.',
  },
  {
    speaker: 'Moderator (Nadia)',
    text: 'Keren. Keputusan hari ini: kita aktifkan isolasi multi-tenant untuk 5 tim pilot dan Dimas selesaikan uji ekspor file lokal besok sore.',
  },
];

export const INITIAL_MOBILE_LOCAL_HISTORY: MobileLocalMeeting[] = [
  {
    id: 'rn_local_01',
    title: 'Briefing Lapangan Cabang Bandung',
    deviceStorageKey: '@suaranote/meetings/rn_local_01',
    savedAtIso: '2026-12-08T07:45:00.000Z',
    durationSec: 485,
    wordCount: 42,
    transcriptText:
      '[00:00] Supervisor: Stok pengiriman pagi sudah siap 95 persen.\n[00:14] Kurir Lead: Rute Pasteur macet, kita alihkan lewat Cipaganti agar tiba sebelum jam 10.',
    summary: {
      executiveSummary:
        'Pengiriman pagi cabang Bandung siap 95% dan rute Pasteur dialihkan melalui Cipaganti untuk menghindari kemacetan.',
      meetingType: 'Briefing Harian (Mobile)',
      keyPoints: ['Kesiapan stok 95%', 'Pengalihan rute ke Cipaganti'],
      decisions: ['Seluruh armada rute barat memakai jalur alternatif Cipaganti'],
      actionItems: [
        {
          id: 'rn-a1',
          task: 'Konfirmasi kedatangan armada gelombang pertama',
          owner: 'Kurir Lead',
          deadline: '10:00 WIB',
          done: false,
        },
      ],
      topics: ['Logistik', 'Bandung'],
    },
    sizeBytes: 1840,
  },
];
