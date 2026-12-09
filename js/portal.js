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

const previewBanner = document.getElementById('previewBanner');
const searchForm = document.getElementById('searchForm');
const searchInput = document.getElementById('searchInput');
const searchBtn = document.getElementById('searchBtn');
const searchAlert = document.getElementById('searchAlert');
const resultsCard = document.getElementById('resultsCard');
const resultsCount = document.getElementById('resultsCount');
const resultsList = document.getElementById('resultsList');
const certificateSection = document.getElementById('certificateSection');
const certCanvas = document.getElementById('certCanvas');

const metaNama = document.getElementById('metaNama');
const metaNip = document.getElementById('metaNip');
const metaUnit = document.getElementById('metaUnit');
const metaTimestamp = document.getElementById('metaTimestamp');

const btnDownloadPdf = document.getElementById('btnDownloadPdf');
const btnCopyLink = document.getElementById('btnCopyLink');
const btnResetSearch = document.getElementById('btnResetSearch');

let cachedTemplate = null;
let cachedBgImage = null;
let activeParticipant = null;

function showAlert(message, type = 'info') {
  searchAlert.textContent = message;
  searchAlert.className = `alert-box alert-${type}`;
  searchAlert.classList.remove('hidden');
}

function hideAlert() {
  searchAlert.classList.add('hidden');
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&')
    .replace(/</g, '<')
    .replace(/>/g, '>')
    .replace(/"/g, '"');
}

async function getTemplateAndBackground() {
  if (cachedTemplate && cachedBgImage) {
    return { template: cachedTemplate, bgImage: cachedBgImage };
  }

  if (IS_PREVIEW) {
    cachedTemplate = {
      background_url: 'TemplateKosong_BerAKHLAK.jpg',
      config: DEFAULT_TEMPLATE_CONFIG
    };
    cachedBgImage = await loadImage(cachedTemplate.background_url);
    return { template: cachedTemplate, bgImage: cachedBgImage };
  }

  if (!supabase) {
    throw new Error('Konfigurasi Supabase belum diisi pada file js/supabase-config.js.');
  }

  const { data, error } = await supabase
    .from('template_settings')
    .select('*')
    .eq('id', 1)
    .single();

  if (error || !data || !data.background_url) {
    throw new Error('Template sertifikat belum dikonfigurasi oleh Admin.');
  }

  cachedTemplate = data;
  cachedBgImage = await loadImage(data.background_url);
  return { template: cachedTemplate, bgImage: cachedBgImage };
}

async function displayParticipantCertificate(participant) {
  try {
    showAlert('Sedang merender pratinjau sertifikat...', 'info');
    resultsCard.classList.add('hidden');

    const { template, bgImage } = await getTemplateAndBackground();
    await renderCertificateToCanvas(certCanvas, bgImage, participant, template.config);

    activeParticipant = participant;
    metaNama.textContent = participant.nama || '-';
    metaNip.textContent = participant.nip && participant.nip !== '-' ? participant.nip : 'Non-ASN / Tidak Ada NIP';
    metaUnit.textContent = participant.unit_kerja || '-';
    metaTimestamp.textContent = participant.timestamp_kegiatan || '-';

    // Perbarui parameter URL agar mudah dibagikan tanpa reload halaman
    const url = new URL(window.location.href);
    url.searchParams.set('id', participant.id);
    window.history.replaceState({}, '', url.toString());

    hideAlert();
    certificateSection.classList.remove('hidden');
    certificateSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (err) {
    showAlert(err.message || 'Terjadi kesalahan saat merender sertifikat.', 'error');
  }
}

function renderMultipleChoices(list) {
  certificateSection.classList.add('hidden');
  resultsCount.textContent = `Ditemukan ${list.length} peserta yang cocok — silakan pilih data Anda:`;
  resultsList.innerHTML = '';

  list.forEach((item) => {
    const row = document.createElement('div');
    row.className = 'result-item';
    row.innerHTML = `
      <div>
        <strong>${escapeHtml(item.nama)}</strong>
        <div style="font-size: 0.84rem; color: var(--text-body);">
          NIP: ${escapeHtml(item.nip || '-')} • ${escapeHtml(item.unit_kerja || '-')}
        </div>
        <div style="font-size: 0.78rem; color: var(--text-muted);">
          Timestamp: ${escapeHtml(item.timestamp_kegiatan || '-')}
        </div>
      </div>
      <button type="button" class="btn btn-primary btn-sm">Pilih & Lihat</button>
    `;
    row.querySelector('button').addEventListener('click', () => {
      displayParticipantCertificate(item);
    });
    resultsList.appendChild(row);
  });

  resultsCard.classList.remove('hidden');
  resultsCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

async function handleSearch(keyword) {
  const q = keyword.trim();
  if (!q) return;

  searchBtn.disabled = true;
  searchBtn.textContent = 'Mencari...';
  hideAlert();
  resultsCard.classList.add('hidden');

  try {
    if (IS_PREVIEW) {
      const matches = PREVIEW_SAMPLE_DATA.filter(
        (p) =>
          p.nama.toLowerCase().includes(q.toLowerCase()) ||
          p.nip.includes(q)
      );
      if (matches.length === 0) {
        showAlert('Data tidak ditemukan pada mode preview.', 'error');
      } else {
        await displayParticipantCertificate(matches[0]);
      }
      return;
    }

    if (!supabase) {
      throw new Error('Koneksi Supabase belum dikonfigurasi.');
    }

    // Cari kecocokan NIP persis atau Nama yang mengandung kata kunci
    const cleanQ = q.replace(/[%_]/g, '');
    const { data, error } = await supabase
      .from('peserta')
      .select('*')
      .or(`nip.eq.${cleanQ},nama.ilike.%${cleanQ}%`)
      .order('nama', { ascending: true })
      .limit(25);

    if (error) throw error;

    if (!data || data.length === 0) {
      certificateSection.classList.add('hidden');
      showAlert('Data peserta tidak ditemukan. Pastikan penulisan NIP (tanpa spasi) atau Nama sudah sesuai.', 'error');
      return;
    }

    if (data.length === 1) {
      await displayParticipantCertificate(data[0]);
    } else {
      hideAlert();
      renderMultipleChoices(data);
    }
  } catch (err) {
    showAlert(err.message || 'Gagal melakukan pencarian data.', 'error');
  } finally {
    searchBtn.disabled = false;
    searchBtn.textContent = 'Cari Sertifikat';
  }
}

async function loadByDirectId(id) {
  showAlert('Memuat sertifikat dari tautan personal...', 'info');
  try {
    if (IS_PREVIEW) {
      await displayParticipantCertificate(PREVIEW_SAMPLE_DATA[0]);
      return;
    }

    if (!supabase) {
      throw new Error('Koneksi Supabase belum dikonfigurasi.');
    }

    const { data, error } = await supabase
      .from('peserta')
      .select('*')
      .eq('id', id)
      .single();

    if (error || !data) {
      showAlert('Tautan sertifikat tidak valid atau data peserta tidak ditemukan.', 'error');
      return;
    }

    searchInput.value = data.nip && data.nip !== '-' ? data.nip : data.nama;
    await displayParticipantCertificate(data);
  } catch (err) {
    showAlert(err.message || 'Gagal memuat sertifikat.', 'error');
  }
}

// Event Listeners
searchForm.addEventListener('submit', (e) => {
  e.preventDefault();
  handleSearch(searchInput.value);
});

btnDownloadPdf.addEventListener('click', () => {
  if (!activeParticipant) return;
  downloadCertificatePDF(certCanvas, activeParticipant);
});

btnCopyLink.addEventListener('click', async () => {
  if (!activeParticipant) return;
  const url = new URL(window.location.href);
  url.searchParams.set('id', activeParticipant.id);
  try {
    await navigator.clipboard.writeText(url.toString());
    const oldText = btnCopyLink.textContent;
    btnCopyLink.textContent = 'Link Tersalin!';
    setTimeout(() => {
      btnCopyLink.textContent = oldText;
    }, 2000);
  } catch {
    prompt('Salin tautan sertifikat berikut:', url.toString());
  }
});

btnResetSearch.addEventListener('click', () => {
  certificateSection.classList.add('hidden');
  resultsCard.classList.add('hidden');
  hideAlert();
  searchInput.value = '';
  searchInput.focus();
  const url = new URL(window.location.href);
  url.searchParams.delete('id');
  window.history.replaceState({}, '', url.toString());
});

// Inisialisasi Awal
(async function initPortal() {
  if (IS_PREVIEW) {
    previewBanner.classList.remove('hidden');
  }
  const params = new URLSearchParams(window.location.search);
  const directId = params.get('id');
  if (directId) {
    await loadByDirectId(directId);
  }
})();