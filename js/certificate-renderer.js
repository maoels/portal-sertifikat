import { DEFAULT_TEMPLATE_CONFIG } from './supabase-config.js';

/**
 * Memuat gambar dengan dukungan CORS agar aman diekspor ke PDF/DataURL
 */
export function loadImage(url) {
  return new Promise((resolve, reject) => {
    if (!url) {
      reject(new Error('URL gambar template belum diatur oleh Admin.'));
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal memuat gambar background sertifikat.'));
    img.src = url;
  });
}

/**
 * Memformat teks NIP sesuai aturan prefix dan hideIfEmpty
 */
export function formatNipDisplay(rawNip, nipConfig) {
  const clean = String(rawNip ?? '').trim();
  const isEmpty = !clean || clean === '-' || clean === '0' || clean.toLowerCase() === 'null';
  if (isEmpty && nipConfig.hideIfEmpty) {
    return '';
  }
  if (isEmpty) {
    return '';
  }
  const prefix = nipConfig.prefix ?? '';
  if (prefix && clean.toUpperCase().startsWith('NIP')) {
    return clean;
  }
  return `${prefix}${clean}`;
}

/**
 * Merender data peserta ke atas HTML5 Canvas pada resolusi penuh gambar asli
 */
export async function renderCertificateToCanvas(canvas, bgImage, participant, rawConfig = {}) {
  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }

  const cfg = {
    nama: { ...DEFAULT_TEMPLATE_CONFIG.nama, ...(rawConfig.nama || {}) },
    nip: { ...DEFAULT_TEMPLATE_CONFIG.nip, ...(rawConfig.nip || {}) },
    timestamp: { ...DEFAULT_TEMPLATE_CONFIG.timestamp, ...(rawConfig.timestamp || {}) }
  };

  const width = bgImage.naturalWidth || 2000;
  const height = bgImage.naturalHeight || 1414;

  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, width, height);

  // 1. Gambar Background Sertifikat
  ctx.drawImage(bgImage, 0, 0, width, height);

  // 2. Render NAMA (Calibri Bold)
  const namaText = String(participant.nama || '').trim();
  if (namaText) {
    ctx.save();
    ctx.font = `${cfg.nama.fontWeight || 'bold'} ${cfg.nama.fontSize}px ${cfg.nama.fontFamily || "'Calibri', 'Carlito', sans-serif"}`;
    ctx.fillStyle = cfg.nama.color || '#1a3626';
    ctx.textAlign = cfg.nama.align || 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(namaText, Number(cfg.nama.x), Number(cfg.nama.y), Number(cfg.nama.maxWidth) || width * 0.8);
    ctx.restore();
  }

  // 3. Render NIP (Calibri Normal)
  const nipText = formatNipDisplay(participant.nip, cfg.nip);
  if (nipText) {
    ctx.save();
    ctx.font = `${cfg.nip.fontWeight || 'normal'} ${cfg.nip.fontSize}px ${cfg.nip.fontFamily || "'Calibri', 'Carlito', sans-serif"}`;
    ctx.fillStyle = cfg.nip.color || '#1a3626';
    ctx.textAlign = cfg.nip.align || 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(nipText, Number(cfg.nip.x), Number(cfg.nip.y), Number(cfg.nip.maxWidth) || width * 0.7);
    ctx.restore();
  }

  // 4. Render Timestamp (Calibri Normal, auto-fit di dalam kotak kiri bawah)
  const tsText = String(participant.timestamp_kegiatan || '').trim();
  if (tsText) {
    ctx.save();
    ctx.font = `${cfg.timestamp.fontWeight || 'normal'} ${cfg.timestamp.fontSize}px ${cfg.timestamp.fontFamily || "'Calibri', 'Carlito', sans-serif"}`;
    ctx.fillStyle = cfg.timestamp.color || '#222222';
    ctx.textAlign = cfg.timestamp.align || 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tsText, Number(cfg.timestamp.x), Number(cfg.timestamp.y), Number(cfg.timestamp.maxWidth) || 350);
    ctx.restore();
  }
}

/**
 * Mengonversi hasil render Canvas menjadi file PDF A4 Landscape siap cetak
 */
export function downloadCertificatePDF(canvas, participant) {
  const { jsPDF } = window.jspdf;
  const imgData = canvas.toDataURL('image/jpeg', 0.96);

  const orientation = canvas.width >= canvas.height ? 'landscape' : 'portrait';
  const pdf = new jsPDF({
    orientation,
    unit: 'mm',
    format: 'a4'
  });

  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();

  pdf.addImage(imgData, 'JPEG', 0, 0, pageWidth, pageHeight, undefined, 'FAST');

  const safeNip = String(participant.nip || 'NONASN')
    .replace(/[^a-zA-Z0-9]/g, '') || 'NONASN';
  const safeNama = String(participant.nama || 'Peserta')
    .trim()
    .replace(/[^a-zA-Z0-9\s]/g, '')
    .replace(/\s+/g, '_');

  pdf.save(`Sertifikat_${safeNip}_${safeNama}.pdf`);
}