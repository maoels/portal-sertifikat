import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

// =========================================================================
// KONFIGURASI APLIKASI
// Ubah IS_PREVIEW menjadi false untuk terhubung 100% ke Supabase (Produksi)
// =========================================================================
export const IS_PREVIEW = false;

export const SUPABASE_URL = 'https://qmbwgdguymbafhzpmdbz.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_2kHSpOdlWEqfjb8mTWa4Uw_YvpQFcHK';

export const supabase = (!IS_PREVIEW && SUPABASE_URL.startsWith('http'))
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

// Konfigurasi default font Calibri / Carlito
export const DEFAULT_TEMPLATE_CONFIG = {
  nama: {
    x: 1000,
    y: 563,
    fontSize: 60,
    maxWidth: 1440,
    fontFamily: "'Calibri', 'Carlito', sans-serif",
    fontWeight: 'bold',
    color: '#1a3626',
    align: 'center'
  },
  nip: {
    x: 1000,
    y: 657,
    fontSize: 34,
    maxWidth: 1200,
    fontFamily: "'Calibri', 'Carlito', sans-serif",
    fontWeight: 'normal',
    color: '#1a3626',
    align: 'center',
    prefix: 'NIP. ',
    hideIfEmpty: true
  },
  timestamp: {
    x: 276,
    y: 1338,
    fontSize: 22,
    maxWidth: 370,
    fontFamily: "'Calibri', 'Carlito', sans-serif",
    fontWeight: 'normal',
    color: '#222222',
    align: 'center'
  }
};

// Data sampel minimal (hanya aktif jika IS_PREVIEW = true)
export const PREVIEW_SAMPLE_DATA = [
  {
    id: '00000000-0000-0000-0000-000000000001',
    timestamp_kegiatan: '08/12/2026 09:30:15',
    peserta_kegiatan: 'Peserta Webinar BerAKHLAK',
    nama: 'MAULANA OKTOPRIANA, S.Kom.',
    nip: '198910222022031004',
    pangkat_golongan: 'Penata Muda / III.a',
    jabatan: 'Ahli Pertama - Pranata Komputer',
    unit_kerja: 'Dinas Pendidikan Kabupaten Ciamis',
    nomor_hp: '081234567890',
    alamat_email: 'peserta@ciamiskab.go.id'
  }
];