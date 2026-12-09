import {
  IS_PREVIEW,
  supabase,
  DEFAULT_TEMPLATE_CONFIG,
  PREVIEW_SAMPLE_DATA
} from './supabase-config.js';
import {
  loadImage,
  renderCertificateToCanvas,
  downloadCertificatePDF
} from './certificate-renderer.js';

// State Global Admin
let currentTemplate = {
  id: 1,
  background_url: '',
  canvas_width: 2000,
  canvas_height: 1414,
  config: JSON.parse(JSON.stringify(DEFAULT_TEMPLATE_CONFIG))
};
let editorBgImage = null;
let draggingField = null;
let allPeserta = [];
let filteredPeserta = [];
let currentPage = 1;
let parsedImportRows = [];
let modalActiveParticipant = null;

// Elemen DOM Utama
const adminPreviewBanner = document.getElementById('adminPreviewBanner');
const loginSection = document.getElementById('loginSection');
const dashboardSection = document.getElementById('dashboardSection');
const mobileBottomNav = document.getElementById('mobileBottomNav');
const loginForm = document.getElementById('loginForm');
const loginEmail = document.getElementById('loginEmail');
const loginPassword = document.getElementById('loginPassword');
const togglePasswordBtn = document.getElementById('togglePasswordBtn');
const loginError = document.getElementById('loginError');
const loginBtn = document.getElementById('loginBtn');
const adminUserEmail = document.getElementById('adminUserEmail');

// Elemen Template Editor
const bgFileInput = document.getElementById('bgFileInput');
const btnUploadBg = document.getElementById('btnUploadBg');
const btnAutoPosition = document.getElementById('btnAutoPosition');
const btnSaveTemplate = document.getElementById('btnSaveTemplate');
const templateSaveStatus = document.getElementById('templateSaveStatus');
const editorCanvas = document.getElementById('editorCanvas');
const sampleSelect = document.getElementById('sampleSelect');

// Elemen Import Excel
const excelDropZone = document.getElementById('excelDropZone');
const excelFileInput = document.getElementById('excelFileInput');
const importProgressStatus = document.getElementById('importProgressStatus');
const importPreviewWrapper = document.getElementById('importPreviewWrapper');
const importPreviewBody = document.getElementById('importPreviewBody');
const statRawRows = document.getElementById('statRawRows');
const statDupRemoved = document.getElementById('statDupRemoved');
const statUniqueRows = document.getElementById('statUniqueRows');
const btnConfirmImport = document.getElementById('btnConfirmImport');

// Elemen Tabel Peserta
const totalPesertaCount = document.getElementById('totalPesertaCount');
const totalAsnCount = document.getElementById('totalAsnCount');
const totalNonAsnCount = document.getElementById('totalNonAsnCount');
const adminSearchInput = document.getElementById('adminSearchInput');
const pageSizeSelect = document.getElementById('pageSizeSelect');
const pesertaTableBody = document.getElementById('pesertaTableBody');
const paginationInfo = document.getElementById('paginationInfo');
const prevPageBtn = document.getElementById('prevPageBtn');
const nextPageBtn = document.getElementById('nextPageBtn');
const btnExportExcelLinks = document.getElementById('btnExportExcelLinks');
const btnDeleteAllPeserta = document.getElementById('btnDeleteAllPeserta');

// Modal Preview
const adminPreviewModal = document.getElementById('adminPreviewModal');
const adminModalCanvas = document.getElementById('adminModalCanvas');
const closeAdminModalBtn = document.getElementById('closeAdminModalBtn');
const modalDownloadPdfBtn = document.getElementById('modalDownloadPdfBtn');
const modalCopyLinkBtn = document.getElementById('modalCopyLinkBtn');

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&')
    .replace(/</g, '<')
    .replace(/>/g, '>')
    .replace(/"/g, '"');
}

function showStatus(el, msg, type = 'info') {
  el.textContent = msg;
  el.className = `alert-box alert-${type}`;
  el.classList.remove('hidden');
}

function buildDirectLink(id) {
  const baseUrl = window.location.href.split('?')[0].replace(/admin\.html$/i, 'index.html');
  const finalBase = baseUrl.endsWith('index.html') ? baseUrl : `${baseUrl.replace(/\/$/, '')}/index.html`;
  return `${finalBase}?id=${id}`;
}

// =========================================================================
// 1. AUTENTIKASI & NAVIGASI TAB
// =========================================================================
togglePasswordBtn.addEventListener('click', () => {
  const isPwd = loginPassword.type === 'password';
  loginPassword.type = isPwd ? 'text' : 'password';
  togglePasswordBtn.textContent = isPwd ? 'Sembunyikan' : 'Lihat';
});

function switchTab(tabId) {
  document.querySelectorAll('.admin-tab').forEach((sec) => {
    sec.classList.toggle('hidden', sec.id !== tabId);
  });
  document.querySelectorAll('.nav-btn, .mobile-nav-btn').forEach((btn) => {
    if (btn.dataset.tab) {
      btn.classList.toggle('active', btn.dataset.tab === tabId);
    }
  });
}

document.querySelectorAll('.nav-btn, .mobile-nav-btn').forEach((btn) => {
  if (btn.dataset.tab) {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  }
});

async function enterDashboard(emailLabel) {
  adminUserEmail.textContent = emailLabel;
  loginSection.classList.add('hidden');
  dashboardSection.classList.remove('hidden');
  if (window.innerWidth <= 768) {
    mobileBottomNav.classList.remove('hidden');
  }
  await Promise.all([loadTemplateSettings(), loadPesertaData()]);
}

loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  loginError.classList.add('hidden');
  loginBtn.disabled = true;
  loginBtn.textContent = 'Memverifikasi...';

  try {
    if (IS_PREVIEW) {
      await enterDashboard('preview-admin@local');
      return;
    }
    if (!supabase) {
      throw new Error('Konfigurasi SUPABASE_URL dan SUPABASE_ANON_KEY belum diisi.');
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email: loginEmail.value.trim(),
      password: loginPassword.value
    });

    if (error) throw error;
    await enterDashboard(data.user?.email || loginEmail.value.trim());
  } catch (err) {
    showStatus(loginError, err.message || 'Gagal login. Periksa email dan kata sandi.', 'error');
  } finally {
    loginBtn.disabled = false;
    loginBtn.textContent = 'Masuk ke Dashboard';
  }
});

async function handleLogout() {
  if (!IS_PREVIEW && supabase) {
    await supabase.auth.signOut();
  }
  dashboardSection.classList.add('hidden');
  mobileBottomNav.classList.add('hidden');
  loginSection.classList.remove('hidden');
}

document.getElementById('logoutBtn').addEventListener('click', handleLogout);
document.getElementById('mobileLogoutBtn').addEventListener('click', handleLogout);

// =========================================================================
// 2. VISUAL TEMPLATE EDITOR (CALIBRI BOLD & NORMAL)
// =========================================================================
function syncInputsFromConfig() {
  const c = currentTemplate.config;
  document.getElementById('namaX').value = Math.round(c.nama.x);
  document.getElementById('namaY').value = Math.round(c.nama.y);
  document.getElementById('namaSize').value = c.nama.fontSize;
  document.getElementById('namaMaxW').value = c.nama.maxWidth;
  document.getElementById('namaColor').value = c.nama.color;
  document.getElementById('namaAlign').value = c.nama.align;

  document.getElementById('nipX').value = Math.round(c.nip.x);
  document.getElementById('nipY').value = Math.round(c.nip.y);
  document.getElementById('nipSize').value = c.nip.fontSize;
  document.getElementById('nipMaxW').value = c.nip.maxWidth;
  document.getElementById('nipPrefix').value = c.nip.prefix ?? 'NIP. ';
  document.getElementById('nipColor').value = c.nip.color;
  document.getElementById('nipHideEmpty').checked = c.nip.hideIfEmpty !== false;

  document.getElementById('tsX').value = Math.round(c.timestamp.x);
  document.getElementById('tsY').value = Math.round(c.timestamp.y);
  document.getElementById('tsSize').value = c.timestamp.fontSize;
  document.getElementById('tsMaxW').value = c.timestamp.maxWidth;
  document.getElementById('tsColor').value = c.timestamp.color;
  document.getElementById('tsAlign').value = c.timestamp.align;
}

function readConfigFromInputs() {
  currentTemplate.config = {
    nama: {
      x: Number(document.getElementById('namaX').value) || 0,
      y: Number(document.getElementById('namaY').value) || 0,
      fontSize: Number(document.getElementById('namaSize').value) || 56,
      maxWidth: Number(document.getElementById('namaMaxW').value) || 1400,
      fontFamily: "'Calibri', 'Carlito', sans-serif",
      fontWeight: 'bold',
      color: document.getElementById('namaColor').value || '#1a3626',
      align: document.getElementById('namaAlign').value || 'center'
    },
    nip: {
      x: Number(document.getElementById('nipX').value) || 0,
      y: Number(document.getElementById('nipY').value) || 0,
      fontSize: Number(document.getElementById('nipSize').value) || 32,
      maxWidth: Number(document.getElementById('nipMaxW').value) || 1200,
      fontFamily: "'Calibri', 'Carlito', sans-serif",
      fontWeight: 'normal',
      color: document.getElementById('nipColor').value || '#1a3626',
      align: 'center',
      prefix: document.getElementById('nipPrefix').value,
      hideIfEmpty: document.getElementById('nipHideEmpty').checked
    },
    timestamp: {
      x: Number(document.getElementById('tsX').value) || 0,
      y: Number(document.getElementById('tsY').value) || 0,
      fontSize: Number(document.getElementById('tsSize').value) || 20,
      maxWidth: Number(document.getElementById('tsMaxW').value) || 340,
      fontFamily: "'Calibri', 'Carlito', sans-serif",
      fontWeight: 'normal',
      color: document.getElementById('tsColor').value || '#222222',
      align: document.getElementById('tsAlign').value || 'center'
    }
  };
}

function getPreviewSampleParticipant() {
  if (sampleSelect.value === 'nonasn') {
    return {
      nama: 'SITI NURHALIZA, S.Pd.',
      nip: '-',
      timestamp_kegiatan: '08/12/2026 09:30:15'
    };
  }
  if (allPeserta.length > 0 && sampleSelect.value === 'first_db') {
    return allPeserta[0];
  }
  return {
    nama: 'MAULANA OKTOPRIANA, S.Kom.',
    nip: '198910222022031004',
    timestamp_kegiatan: '08/12/2026 09:30:15'
  };
}

async function refreshEditorCanvas() {
  if (!editorBgImage) {
    editorCanvas.width = 1000;
    editorCanvas.height = 707;
    const ctx = editorCanvas.getContext('2d');
    ctx.fillStyle = '#f3f4f6';
    ctx.fillRect(0, 0, 1000, 707);
    ctx.fillStyle = '#6b7280';
    ctx.font = 'bold 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Silakan unggah gambar template sertifikat terlebih dahulu', 500, 350);
    return;
  }

  await renderCertificateToCanvas(
    editorCanvas,
    editorBgImage,
    getPreviewSampleParticipant(),
    currentTemplate.config
  );
}

// Pasang listener ke seluruh input kontrol editor
[
  'namaX', 'namaY', 'namaSize', 'namaMaxW', 'namaColor', 'namaAlign',
  'nipX', 'nipY', 'nipSize', 'nipMaxW', 'nipPrefix', 'nipColor', 'nipHideEmpty',
  'tsX', 'tsY', 'tsSize', 'tsMaxW', 'tsColor', 'tsAlign'
].forEach((id) => {
  document.getElementById(id).addEventListener('input', () => {
    readConfigFromInputs();
    refreshEditorCanvas();
  });
});

sampleSelect.addEventListener('change', refreshEditorCanvas);

// Drag-and-drop langsung di atas kanvas editor
function getCanvasCoordinates(evt) {
  const rect = editorCanvas.getBoundingClientRect();
  const scaleX = editorCanvas.width / rect.width;
  const scaleY = editorCanvas.height / rect.height;
  const clientX = evt.touches ? evt.touches[0].clientX : evt.clientX;
  const clientY = evt.touches ? evt.touches[0].clientY : evt.clientY;
  return {
    x: (clientX - rect.left) * scaleX,
    y: (clientY - rect.top) * scaleY
  };
}

editorCanvas.addEventListener('mousedown', (e) => {
  if (!editorBgImage) return;
  const pos = getCanvasCoordinates(e);
  const c = currentTemplate.config;
  const targets = [
    { key: 'nama', dist: Math.hypot(pos.x - c.nama.x, pos.y - c.nama.y) },
    { key: 'nip', dist: Math.hypot(pos.x - c.nip.x, pos.y - c.nip.y) },
    { key: 'timestamp', dist: Math.hypot(pos.x - c.timestamp.x, pos.y - c.timestamp.y) }
  ];
  targets.sort((a, b) => a.dist - b.dist);
  if (targets[0].dist < editorCanvas.width * 0.18) {
    draggingField = targets[0].key;
  }
});

window.addEventListener('mousemove', (e) => {
  if (!draggingField) return;
  const pos = getCanvasCoordinates(e);
  currentTemplate.config[draggingField].x = Math.round(pos.x);
  currentTemplate.config[draggingField].y = Math.round(pos.y);
  syncInputsFromConfig();
  refreshEditorCanvas();
});

window.addEventListener('mouseup', () => {
  draggingField = null;
});

function applySmartProportionalDefaults(w, h) {
  currentTemplate.config = {
    nama: {
      ...currentTemplate.config.nama,
      x: Math.round(w * 0.50),
      y: Math.round(h * 0.398),
      fontSize: Math.round(h * 0.042),
      maxWidth: Math.round(w * 0.72),
      fontFamily: "'Calibri', 'Carlito', sans-serif",
      fontWeight: 'bold'
    },
    nip: {
      ...currentTemplate.config.nip,
      x: Math.round(w * 0.50),
      y: Math.round(h * 0.465),
      fontSize: Math.round(h * 0.024),
      maxWidth: Math.round(w * 0.60),
      fontFamily: "'Calibri', 'Carlito', sans-serif",
      fontWeight: 'normal'
    },
    timestamp: {
      ...currentTemplate.config.timestamp,
      x: Math.round(w * 0.138),
      y: Math.round(h * 0.946),
      fontSize: Math.round(h * 0.0155),
      maxWidth: Math.round(w * 0.185),
      fontFamily: "'Calibri', 'Carlito', sans-serif",
      fontWeight: 'normal'
    }
  };
  syncInputsFromConfig();
  refreshEditorCanvas();
}

btnAutoPosition.addEventListener('click', () => {
  const w = editorBgImage ? editorBgImage.naturalWidth : 2000;
  const h = editorBgImage ? editorBgImage.naturalHeight : 1414;
  applySmartProportionalDefaults(w, h);
  showStatus(templateSaveStatus, 'Posisi default proporsional diterapkan. Klik "Simpan Pengaturan" untuk menyimpan.', 'info');
});

btnUploadBg.addEventListener('click', () => bgFileInput.click());

bgFileInput.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;

  showStatus(templateSaveStatus, 'Mengunggah gambar template ke Supabase Storage...', 'info');
  try {
    if (IS_PREVIEW) {
      const localUrl = URL.createObjectURL(file);
      editorBgImage = await loadImage(localUrl);
      currentTemplate.background_url = localUrl;
      applySmartProportionalDefaults(editorBgImage.naturalWidth, editorBgImage.naturalHeight);
      showStatus(templateSaveStatus, 'Gambar dimuat (Mode Preview).', 'success');
      return;
    }

    const ext = file.name.split('.').pop() || 'jpg';
    const filePath = `templates/template-aktif-${Date.now()}.${ext}`;

    const { error: uploadErr } = await supabase.storage
      .from('certificate-assets')
      .upload(filePath, file, { upsert: true });

    if (uploadErr) throw uploadErr;

    const { data: pubData } = supabase.storage
      .from('certificate-assets')
      .getPublicUrl(filePath);

    const publicUrl = pubData.publicUrl;
    editorBgImage = await loadImage(publicUrl);

    currentTemplate.background_url = publicUrl;
    currentTemplate.canvas_width = editorBgImage.naturalWidth;
    currentTemplate.canvas_height = editorBgImage.naturalHeight;

    applySmartProportionalDefaults(editorBgImage.naturalWidth, editorBgImage.naturalHeight);
    showStatus(templateSaveStatus, 'Gambar template berhasil diunggah! Sesuaikan posisi lalu klik "Simpan Pengaturan".', 'success');
  } catch (err) {
    showStatus(templateSaveStatus, err.message || 'Gagal mengunggah gambar template.', 'error');
  }
});

btnSaveTemplate.addEventListener('click', async () => {
  readConfigFromInputs();
  btnSaveTemplate.disabled = true;
  btnSaveTemplate.textContent = 'Menyimpan...';

  try {
    if (IS_PREVIEW) {
      showStatus(templateSaveStatus, 'Pengaturan template tersimpan di memori preview.', 'success');
      return;
    }

    const { error } = await supabase
      .from('template_settings')
      .upsert({
        id: 1,
        background_url: currentTemplate.background_url,
        canvas_width: currentTemplate.canvas_width,
        canvas_height: currentTemplate.canvas_height,
        config: currentTemplate.config,
        updated_at: new Date().toISOString()
      });

    if (error) throw error;
    showStatus(templateSaveStatus, 'Pengaturan template berhasil disimpan! Seluruh peserta otomatis menggunakan tata letak ini.', 'success');
  } catch (err) {
    showStatus(templateSaveStatus, err.message || 'Gagal menyimpan pengaturan template.', 'error');
  } finally {
    btnSaveTemplate.disabled = false;
    btnSaveTemplate.textContent = 'Simpan Pengaturan';
  }
});

async function loadTemplateSettings() {
  try {
    if (IS_PREVIEW) {
      syncInputsFromConfig();
      await refreshEditorCanvas();
      return;
    }

    const { data, error } = await supabase
      .from('template_settings')
      .select('*')
      .eq('id', 1)
      .single();

    if (!error && data) {
      currentTemplate = {
        ...currentTemplate,
        ...data,
        config: {
          nama: { ...DEFAULT_TEMPLATE_CONFIG.nama, ...(data.config?.nama || {}) },
          nip: { ...DEFAULT_TEMPLATE_CONFIG.nip, ...(data.config?.nip || {}) },
          timestamp: { ...DEFAULT_TEMPLATE_CONFIG.timestamp, ...(data.config?.timestamp || {}) }
        }
      };
      if (data.background_url) {
        editorBgImage = await loadImage(data.background_url);
      }
    }
    syncInputsFromConfig();
    await refreshEditorCanvas();
  } catch (err) {
    console.error(err);
  }
}

// =========================================================================
// 3. PARSER EXCEL 9 KOLOM & SMART DEDUPLICATION
// =========================================================================
function formatExcelTimestamp(val) {
  if (val === null || val === undefined || val === '') return '';
  if (typeof val === 'number') {
    const totalSeconds = Math.round((val - 25569) * 86400);
    const date = new Date(totalSeconds * 1000);
    const dd = String(date.getUTCDate()).padStart(2, '0');
    const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
    const yyyy = date.getUTCFullYear();
    const hh = String(date.getUTCHours()).padStart(2, '0');
    const min = String(date.getUTCMinutes()).padStart(2, '0');
    const ss = String(date.getUTCSeconds()).padStart(2, '0');
    return `${dd}/${mm}/${yyyy} ${hh}:${min}:${ss}`;
  }
  const str = String(val).trim();
  if (/^\d{2}\/\d{2}\/\d{4}\s+\d{2}:\d{2}(:\d{2})?$/.test(str)) {
    return str.length === 16 ? `${str}:00` : str;
  }
  const parsed = new Date(str);
  if (!isNaN(parsed.getTime())) {
    const dd = String(parsed.getDate()).padStart(2, '0');
    const mm = String(parsed.getMonth() + 1).padStart(2, '0');
    const yyyy = parsed.getFullYear();
    const hh = String(parsed.getHours()).padStart(2, '0');
    const min = String(parsed.getMinutes()).padStart(2, '0');
    const ss = String(parsed.getSeconds()).padStart(2, '0');
    return `${dd}/${mm}/${yyyy} ${hh}:${min}:${ss}`;
  }
  return str;
}

function normalizeHeaderKey(key) {
  return String(key || '').toUpperCase().replace(/\s+/g, ' ').trim();
}

function mapRawExcelRow(rawRow) {
  const norm = {};
  Object.keys(rawRow).forEach((k) => {
    norm[normalizeHeaderKey(k)] = rawRow[k];
  });

  const rawNip = String(norm['NIP'] ?? '').trim();
  const cleanNip = rawNip === '' ? '-' : rawNip;

  return {
    timestamp_kegiatan: formatExcelTimestamp(norm['TIMESTAMP']),
    peserta_kegiatan: String(norm['PESERTA KEGIATAN'] ?? '').trim(),
    nama: String(norm['NAMA'] ?? '').trim(),
    nip: cleanNip,
    pangkat_golongan: String(norm['PANGKAT/GOLONGAN'] ?? norm['PANGKAT / GOLONGAN'] ?? '').trim(),
    jabatan: String(norm['JABATAN'] ?? '').trim(),
    unit_kerja: String(norm['UNIT KERJA'] ?? '').trim(),
    nomor_hp: String(norm['NOMOR HP/WA'] ?? norm['NOMOR HP / WA'] ?? '').trim(),
    alamat_email: String(norm['ALAMAT EMAIL'] ?? '').trim()
  };
}

function deduplicateParticipants(rows, strategy = 'last') {
  const map = new Map();
  rows.forEach((row) => {
    if (!row.nama) return;
    const nipDigits = row.nip.replace(/[^0-9]/g, '');
    const isAsn = nipDigits.length >= 8;
    const uniqueKey = isAsn
      ? `NIP_${nipDigits}`
      : `NONASN_${row.nama.toUpperCase()}_${row.unit_kerja.toUpperCase()}`;

    if (!map.has(uniqueKey)) {
      map.set(uniqueKey, row);
    } else if (strategy === 'last') {
      map.set(uniqueKey, row);
    }
  });
  return Array.from(map.values());
}

excelDropZone.addEventListener('click', () => excelFileInput.click());

excelFileInput.addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (evt) => {
    try {
      const data = new Uint8Array(evt.target.result);
      const workbook = XLSX.read(data, { type: 'array', cellDates: false });
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
      const rawJson = XLSX.utils.sheet_to_json(firstSheet, { defval: '' });

      const mapped = rawJson.map(mapRawExcelRow).filter((r) => r.nama !== '');
      const strategy = document.querySelector('input[name="dupStrategy"]:checked')?.value || 'last';
      parsedImportRows = deduplicateParticipants(mapped, strategy);

      statRawRows.textContent = mapped.length;
      statDupRemoved.textContent = mapped.length - parsedImportRows.length;
      statUniqueRows.textContent = parsedImportRows.length;

      importPreviewBody.innerHTML = parsedImportRows
        .slice(0, 10)
        .map(
          (r) => `
          <tr>
            <td>${escapeHtml(r.timestamp_kegiatan)}</td>
            <td><strong>${escapeHtml(r.nama)}</strong></td>
            <td>${escapeHtml(r.nip)}</td>
            <td>${escapeHtml(r.jabatan)}</td>
            <td>${escapeHtml(r.unit_kerja)}</td>
          </tr>
        `
        )
        .join('');

      importPreviewWrapper.classList.remove('hidden');
      importProgressStatus.classList.add('hidden');
    } catch (err) {
      showStatus(importProgressStatus, `Gagal membaca file Excel: ${err.message}`, 'error');
    }
  };
  reader.readAsArrayBuffer(file);
});

btnConfirmImport.addEventListener('click', async () => {
  if (parsedImportRows.length === 0) return;

  const importMode = document.querySelector('input[name="importMode"]:checked')?.value || 'append';
  btnConfirmImport.disabled = true;
  btnConfirmImport.textContent = 'Mengimpor...';
  showStatus(importProgressStatus, `Menyimpan ${parsedImportRows.length} data peserta ke Supabase...`, 'info');

  try {
    if (IS_PREVIEW) {
      allPeserta = parsedImportRows.map((r, i) => ({
        ...r,
        id: `preview-uuid-${i + 1}`
      }));
      applyPesertaFilter();
      showStatus(importProgressStatus, 'Berhasil diimpor ke memori preview.', 'success');
      return;
    }

    if (importMode === 'replace') {
      const { error: delErr } = await supabase
        .from('peserta')
        .delete()
        .neq('id', '00000000-0000-0000-0000-000000000000');
      if (delErr) throw delErr;
    }

    // Batch insert per 500 baris
    const batchSize = 500;
    for (let i = 0; i < parsedImportRows.length; i += batchSize) {
      const chunk = parsedImportRows.slice(i, i + batchSize);
      const { error } = await supabase.from('peserta').insert(chunk);
      if (error) throw error;
    }

    showStatus(
      importProgressStatus,
      `Sukses! ${parsedImportRows.length} data peserta telah masuk ke database Supabase.`,
      'success'
    );
    importPreviewWrapper.classList.add('hidden');
    excelFileInput.value = '';
    await loadPesertaData();
    switchTab('tab-peserta');
  } catch (err) {
    showStatus(importProgressStatus, err.message || 'Gagal mengimpor data ke Supabase.', 'error');
  } finally {
    btnConfirmImport.disabled = false;
    btnConfirmImport.textContent = 'Simpan ke Database Supabase';
  }
});

// =========================================================================
// 4. MANAJEMEN DATA PESERTA & EXPORT DIRECT LINK
// =========================================================================
async function loadPesertaData() {
  try {
    if (IS_PREVIEW) {
      allPeserta = [...PREVIEW_SAMPLE_DATA];
      applyPesertaFilter();
      return;
    }

    const { data, error } = await supabase
      .from('peserta')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) throw error;
    allPeserta = data || [];

    // Tambahkan opsi sampel dari DB ke dropdown editor template
    if (allPeserta.length > 0 && !sampleSelect.querySelector('option[value="first_db"]')) {
      const opt = document.createElement('option');
      opt.value = 'first_db';
      opt.textContent = `Data DB: ${allPeserta[0].nama}`;
      sampleSelect.appendChild(opt);
    }

    applyPesertaFilter();
  } catch (err) {
    pesertaTableBody.innerHTML = `<tr><td colspan="6" style="color: var(--danger); text-align: center;">${escapeHtml(err.message)}</td></tr>`;
  }
}

function applyPesertaFilter() {
  const q = adminSearchInput.value.trim().toLowerCase();
  filteredPeserta = allPeserta.filter(
    (p) =>
      p.nama.toLowerCase().includes(q) ||
      p.nip.toLowerCase().includes(q) ||
      p.unit_kerja.toLowerCase().includes(q)
  );

  // Update Statistik
  const asnCount = allPeserta.filter((p) => p.nip && p.nip !== '-').length;
  totalPesertaCount.textContent = allPeserta.length;
  totalAsnCount.textContent = asnCount;
  totalNonAsnCount.textContent = allPeserta.length - asnCount;

  currentPage = 1;
  renderPesertaTable();
}

function renderPesertaTable() {
  const pageSize = Number(pageSizeSelect.value) || 10;
  const total = filteredPeserta.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  if (currentPage > totalPages) currentPage = totalPages;

  const start = (currentPage - 1) * pageSize;
  const slice = filteredPeserta.slice(start, start + pageSize);

  if (slice.length === 0) {
    pesertaTableBody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--text-muted); padding: 24px;">Belum ada data peserta. Silakan unggah melalui menu Import Excel.</td></tr>`;
    paginationInfo.textContent = 'Menampilkan 0 data';
    prevPageBtn.disabled = true;
    nextPageBtn.disabled = true;
    return;
  }

  pesertaTableBody.innerHTML = '';
  slice.forEach((p, idx) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${start + idx + 1}</td>
      <td style="white-space: nowrap;">${escapeHtml(p.timestamp_kegiatan)}</td>
      <td><strong>${escapeHtml(p.nama)}</strong></td>
      <td>${escapeHtml(p.nip)}</td>
      <td>${escapeHtml(p.unit_kerja)}</td>
      <td style="white-space: nowrap;">
        <button type="button" class="btn btn-secondary btn-sm btn-preview-row">Preview</button>
        <button type="button" class="btn btn-primary btn-sm btn-copy-row">Salin Link</button>
        <button type="button" class="btn btn-danger btn-sm btn-del-row">Hapus</button>
      </td>
    `;

    tr.querySelector('.btn-preview-row').addEventListener('click', () => openAdminPreview(p));
    tr.querySelector('.btn-copy-row').addEventListener('click', async (e) => {
      const link = buildDirectLink(p.id);
      await navigator.clipboard.writeText(link);
      e.target.textContent = 'Tersalin!';
      setTimeout(() => {
        e.target.textContent = 'Salin Link';
      }, 1500);
    });
    tr.querySelector('.btn-del-row').addEventListener('click', () => deleteSinglePeserta(p));

    pesertaTableBody.appendChild(tr);
  });

  paginationInfo.textContent = `Menampilkan ${start + 1}–${Math.min(start + pageSize, total)} dari ${total} peserta`;
  prevPageBtn.disabled = currentPage <= 1;
  nextPageBtn.disabled = currentPage >= totalPages;
}

adminSearchInput.addEventListener('input', applyPesertaFilter);
pageSizeSelect.addEventListener('change', () => {
  currentPage = 1;
  renderPesertaTable();
});
prevPageBtn.addEventListener('click', () => {
  if (currentPage > 1) {
    currentPage--;
    renderPesertaTable();
  }
});
nextPageBtn.addEventListener('click', () => {
  currentPage++;
  renderPesertaTable();
});

async function deleteSinglePeserta(participant) {
  if (!confirm(`Hapus data sertifikat atas nama "${participant.nama}"?`)) return;
  if (!IS_PREVIEW && supabase) {
    const { error } = await supabase.from('peserta').delete().eq('id', participant.id);
    if (error) {
      alert(`Gagal menghapus: ${error.message}`);
      return;
    }
  }
  allPeserta = allPeserta.filter((item) => item.id !== participant.id);
  applyPesertaFilter();
}

btnDeleteAllPeserta.addEventListener('click', async () => {
  if (allPeserta.length === 0) return;
  if (!confirm(`PERINGATAN: Hapus seluruh (${allPeserta.length}) data peserta dari database?`)) return;

  if (!IS_PREVIEW && supabase) {
    const { error } = await supabase
      .from('peserta')
      .delete()
      .neq('id', '00000000-0000-0000-0000-000000000000');
    if (error) {
      alert(`Gagal menghapus semua data: ${error.message}`);
      return;
    }
  }
  allPeserta = [];
  applyPesertaFilter();
});

// Export Excel + Kolom DIRECT_LINK
btnExportExcelLinks.addEventListener('click', () => {
  if (allPeserta.length === 0) {
    alert('Belum ada data peserta untuk di-export.');
    return;
  }

  const exportRows = allPeserta.map((p, idx) => ({
    NO: idx + 1,
    Timestamp: p.timestamp_kegiatan,
    'PESERTA KEGIATAN': p.peserta_kegiatan,
    NAMA: p.nama,
    NIP: p.nip,
    'PANGKAT/GOLONGAN': p.pangkat_golongan,
    JABATAN: p.jabatan,
    'UNIT KERJA': p.unit_kerja,
    'NOMOR HP/WA': p.nomor_hp,
    'ALAMAT EMAIL': p.alamat_email,
    DIRECT_LINK: buildDirectLink(p.id)
  }));

  const ws = XLSX.utils.json_to_sheet(exportRows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Rekap_Link_Sertifikat');
  XLSX.writeFile(wb, `Rekap_Sertifikat_DirectLink_${new Date().toISOString().slice(0, 10)}.xlsx`);
});

// Modal Preview Admin
async function openAdminPreview(participant) {
  if (!editorBgImage) {
    alert('Silakan unggah dan simpan gambar template sertifikat terlebih dahulu pada Tab 1.');
    return;
  }
  modalActiveParticipant = participant;
  await renderCertificateToCanvas(adminModalCanvas, editorBgImage, participant, currentTemplate.config);
  adminPreviewModal.classList.remove('hidden');
}

closeAdminModalBtn.addEventListener('click', () => {
  adminPreviewModal.classList.add('hidden');
});

modalDownloadPdfBtn.addEventListener('click', () => {
  if (modalActiveParticipant) {
    downloadCertificatePDF(adminModalCanvas, modalActiveParticipant);
  }
});

modalCopyLinkBtn.addEventListener('click', async () => {
  if (!modalActiveParticipant) return;
  await navigator.clipboard.writeText(buildDirectLink(modalActiveParticipant.id));
  modalCopyLinkBtn.textContent = 'Link Tersalin!';
  setTimeout(() => {
    modalCopyLinkBtn.textContent = 'Salin Direct Link';
  }, 1500);
});

// Cek Sesi Login Aktif Saat Halaman Dibuka
(async function initAdmin() {
  if (IS_PREVIEW) {
    adminPreviewBanner.classList.remove('hidden');
    await enterDashboard('preview-admin@local');
    return;
  }

  if (supabase) {
    const { data } = await supabase.auth.getSession();
    if (data?.session?.user) {
      await enterDashboard(data.session.user.email);
    }
  }
})();