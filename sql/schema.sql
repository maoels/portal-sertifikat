-- 1. Aktifkan ekstensi UUID
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 2. Tabel Peserta
CREATE TABLE IF NOT EXISTS public.peserta (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  timestamp_kegiatan TEXT NOT NULL DEFAULT '',
  peserta_kegiatan TEXT NOT NULL DEFAULT '',
  nama TEXT NOT NULL,
  nip TEXT NOT NULL DEFAULT '-',
  pangkat_golongan TEXT NOT NULL DEFAULT '',
  jabatan TEXT NOT NULL DEFAULT '',
  unit_kerja TEXT NOT NULL DEFAULT '',
  nomor_hp TEXT NOT NULL DEFAULT '',
  alamat_email TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indeks untuk mempercepat pencarian berdasarkan NIP dan Nama
CREATE INDEX IF NOT EXISTS idx_peserta_nip ON public.peserta (nip);
CREATE INDEX IF NOT EXISTS idx_peserta_nama ON public.peserta (nama);

-- 3. Tabel Konfigurasi Template Sertifikat (Single Row id = 1)
CREATE TABLE IF NOT EXISTS public.template_settings (
  id INT PRIMARY KEY DEFAULT 1,
  background_url TEXT NOT NULL DEFAULT '',
  canvas_width INT NOT NULL DEFAULT 2000,
  canvas_height INT NOT NULL DEFAULT 1414,
  config JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT single_template_row CHECK (id = 1)
);

-- Masukkan baris awal default agar siap digunakan
INSERT INTO public.template_settings (id, background_url, canvas_width, canvas_height, config)
VALUES (
  1,
  '',
  2000,
  1414,
  '{
    "nama": {
      "x": 1000,
      "y": 563,
      "fontSize": 60,
      "maxWidth": 1440,
      "fontFamily": "''Calibri'', ''Carlito'', sans-serif",
      "fontWeight": "bold",
      "color": "#1a3626",
      "align": "center"
    },
    "nip": {
      "x": 1000,
      "y": 657,
      "fontSize": 34,
      "maxWidth": 1200,
      "fontFamily": "''Calibri'', ''Carlito'', sans-serif",
      "fontWeight": "normal",
      "color": "#1a3626",
      "align": "center",
      "prefix": "NIP. ",
      "hideIfEmpty": true
    },
    "timestamp": {
      "x": 276,
      "y": 1338,
      "fontSize": 22,
      "maxWidth": 370,
      "fontFamily": "''Calibri'', ''Carlito'', sans-serif",
      "fontWeight": "normal",
      "color": "#222222",
      "align": "center"
    }
  }'::jsonb
)
ON CONFLICT (id) DO NOTHING;

-- 4. Aktifkan Row Level Security (RLS)
ALTER TABLE public.peserta ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.template_settings ENABLE ROW LEVEL SECURITY;

-- Kebijakan RLS Tabel Peserta
DROP POLICY IF EXISTS "Publik dapat membaca data peserta" ON public.peserta;
CREATE POLICY "Publik dapat membaca data peserta"
  ON public.peserta FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Admin dapat menambah data peserta" ON public.peserta;
CREATE POLICY "Admin dapat menambah data peserta"
  ON public.peserta FOR INSERT
  TO authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "Admin dapat mengubah data peserta" ON public.peserta;
CREATE POLICY "Admin dapat mengubah data peserta"
  ON public.peserta FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "Admin dapat menghapus data peserta" ON public.peserta;
CREATE POLICY "Admin dapat menghapus data peserta"
  ON public.peserta FOR DELETE
  TO authenticated
  USING (true);

-- Kebijakan RLS Tabel Template Settings
DROP POLICY IF EXISTS "Publik dapat membaca pengaturan template" ON public.template_settings;
CREATE POLICY "Publik dapat membaca pengaturan template"
  ON public.template_settings FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Admin dapat menyimpan pengaturan template" ON public.template_settings;
CREATE POLICY "Admin dapat menyimpan pengaturan template"
  ON public.template_settings FOR INSERT
  TO authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "Admin dapat memperbarui pengaturan template" ON public.template_settings;
CREATE POLICY "Admin dapat memperbarui pengaturan template"
  ON public.template_settings FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- 5. Buat Storage Bucket untuk Gambar Background Sertifikat
INSERT INTO storage.buckets (id, name, public)
VALUES ('certificate-assets', 'certificate-assets', true)
ON CONFLICT (id) DO UPDATE SET public = true;

-- Kebijakan RLS Storage Bucket certificate-assets
DROP POLICY IF EXISTS "Akses baca publik certificate-assets" ON storage.objects;
CREATE POLICY "Akses baca publik certificate-assets"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'certificate-assets');

DROP POLICY IF EXISTS "Admin unggah file certificate-assets" ON storage.objects;
CREATE POLICY "Admin unggah file certificate-assets"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'certificate-assets');

DROP POLICY IF EXISTS "Admin update file certificate-assets" ON storage.objects;
CREATE POLICY "Admin update file certificate-assets"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (bucket_id = 'certificate-assets');

DROP POLICY IF EXISTS "Admin hapus file certificate-assets" ON storage.objects;
CREATE POLICY "Admin hapus file certificate-assets"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'certificate-assets');