/**
 * IHSR — World Athletics CECS Level I Yogyakarta 2027
 * Sistem registrasi web → Google Sheets + Google Drive
 *
 * Cara kerja singkat:
 *  - doGet() menampilkan formulir (Index.html) langsung dari Apps Script.
 *  - doPost() menerima kiriman dari formulir yang di-hosting di Vercel.
 *  - submitRegistration() memvalidasi isian, menyimpan dokumen ke subfolder
 *    per peserta di folder Drive, menambah satu baris data lengkap di tab
 *    REGISTRASI_WEB (Sheet2), lalu mengisi ID/nama/kategori/paket di MASTER_ADMIN.
 *  - Jalankan setup() sekali dari editor untuk membuat tab dan memberi izin.
 */

const CONFIG = {
  SPREADSHEET_ID: '1VzZRQ_W5zF2qE6ckMYFIgYfSF5TCdjWoe9z4SIp2MGA', // IHSR | CECS Level I 2027 — Registrasi & Keuangan
  FOLDER_ID: '1wBABieXnfSRP4yClz-dAxOXE722SudtiaJR009Bt1XShtYQWtd_HHZ3opl5M3B4pX2y6wIZ7', // folder dokumen peserta
  SHEET_ID: 1331300996,        // tab data lengkap (gid dari link Sheet2); dicari lewat ID agar aman jika di-rename
  SHEET_NAME: 'REGISTRASI_WEB', // nama tab tsb. setelah setup()
  MASTER_SHEET_ID: 121352198,   // MASTER_ADMIN (gid=121352198); dicari lewat ID agar aman jika di-rename
  MASTER_SHEET: 'MASTER_ADMIN', // ringkasan admin: ID, nama, kategori, paket → rumus tarif/DP berjalan otomatis
  MASTER_FIRST_ROW: 2,
  MASTER_LAST_ROW: 151,         // baris terakhir yang sudah berisi rumus (catatan ada di bawahnya)
  ID_PREFIX: 'CECS27-',
  OPEN: true,                 // ubah ke false untuk menutup pendaftaran
  SEND_CONFIRMATION: true,    // email konfirmasi ke peserta
  ADMIN_EMAIL: '',            // isi email admin jika ingin notifikasi tiap registrasi baru
  REPLY_TO: '',               // alamat balasan email konfirmasi (kosong = akun pemilik script)
  BLOCK_DUPLICATE_EMAIL: true,
  MAX_FILE_BYTES: 6 * 1024 * 1024,
  PAGE_TITLE: 'Registrasi — World Athletics CECS Level I Yogyakarta 2027 | IHSR'
};

// Pilihan di form → kategori tarif (sama dengan TARIF_INTERNAL).
// Invitasi dipecah: Mahasiswa → Mahasiswa Invitasi (Kampus Lain), Umum → Peserta Umum.
// Kategori "Umum" (mendaftar tanpa undangan) juga → Peserta Umum; bedanya terlihat di kolom JENIS INVITASI (kosong).
const KATEGORI_FORM = ['Mahasiswa Aktif FIKK UNY', 'Alumni FIKK UNY', 'Invitasi', 'Umum'];
const INVITASI_KE_TARIF = { Mahasiswa: 'Mahasiswa Invitasi (Kampus Lain)', Umum: 'Peserta Umum' };
const PAKET = ['Mandiri', 'Lengkap'];
const SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL'];

// Kolom tab REGISTRASI_WEB. Judul mengikuti "Jawaban Formulir 1" agar mudah dirujuk MASTER_ADMIN.
const COLUMNS = [
  ['_id', 'ID REGISTRASI'],
  ['_ts', 'Cap waktu'],
  ['_status', 'STATUS VERIFIKASI (admin)'],
  ['email', 'Alamat Email'],
  ['nama', 'NAMA LENGKAP SESUAI IDENTITAS'],
  ['wa', 'NOMOR WHATSAPP AKTIF'],
  ['wa_akun', 'Apakah sudah memiliki akun World Athletics?'],
  ['wa_email', 'ALAMAT EMAIL WORLD ATHLETICS'],
  ['tgl_lahir', 'TANGGAL LAHIR'],
  ['tempat_lahir', 'TEMPAT LAHIR'],
  ['jk', 'JENIS KELAMIN'],
  ['kota', 'KOTA/KABUPATEN DOMISILI'],
  ['prov', 'PROVINSI DOMISILI'],
  ['kategori', 'KATEGORI KEPESERTAAN'],
  ['inv_jenis', 'JENIS INVITASI (Mahasiswa/Umum; kosong = bukan invitasi)'],
  ['paket', 'PILIHAN PAKET'],
  ['_tarifkey', 'KUNCI TARIF (Kategori|Paket)'],
  ['aktif_prodi', 'Program studi di UNY (mahasiswa aktif)'],
  ['aktif_nim', 'NIM mahasiswa aktif UNY'],
  ['alumni_prodi', 'Program studi asal UNY (alumni)'],
  ['alumni_tahun', 'Tahun lulus UNY'],
  ['inv_pt', 'Nama perguruan tinggi asal (invitasi)'],
  ['inv_prodi', 'Program studi/jurusan (invitasi)'],
  ['inv_nim', 'NIM/nomor mahasiswa (invitasi)'],
  ['inv_pic', 'Dosen/koordinator/kontak yang menyampaikan invitasi'],
  ['umum_latar', 'LATAR BELAKANG (peserta umum)'],
  ['klub', 'Klub/instansi tempat melatih atau beraktivitas (jika ada)'],
  ['pengalaman', 'Pengalaman sebagai pelatih/atlet'],
  ['spesialisasi', 'Spesialisasi/nomor atletik utama'],
  ['spes_lain', 'NOMOR SPESIALISASI LAIN (opsional)'],
  ['jersey', 'Ukuran jersey'],
  ['polo', 'Ukuran polo'],
  ['penginapan', 'Kebutuhan penginapan (khusus peserta Paket Lengkap)'],
  ['akses', 'Apakah memerlukan dukungan akses saat pelatihan?'],
  ['akses_ket', 'Keterangan dukungan akses'],
  ['ok_data', 'Saya menyatakan data pendaftaran ini benar dan dapat diverifikasi panitia.'],
  ['ok_ketentuan', 'Saya telah membaca dan menyetujui ketentuan kepesertaan, DP 50%, pelunasan H-2 briefing, serta kebijakan refund Model B.'],
  ['ok_privasi', 'Saya memahami data digunakan terbatas untuk pendaftaran, pembelajaran, penerbitan sertifikat jika memenuhi syarat, dan administrasi kegiatan.'],
  ['ok_cecs', 'Saya menyatakan kesediaan penuh untuk mematuhi seluruh regulasi, kode etik, dan kurikulum yang ditetapkan dalam World Athletics Coaching Education and Certification System (CECS) Level 1.'],
  ['ok_komitmen', 'Saya berkomitmen untuk mengikuti seluruh rangkaian kegiatan secara disiplin, menjaga profesionalisme, dan menerima segala keputusan yang ditetapkan oleh instruktur serta penyelenggara demi integritas kepelatihan atletik dunia.'],
  ['publikasi', 'Apakah Anda bersedia foto/video kegiatan yang memuat diri Anda digunakan sebagai dokumentasi publikasi IHSR?'],
  ['f_pasfoto', 'PAS FOTO 3x4'],
  ['f_ktp', 'KARTU TANDA PENDUDUK (KTP)'],
  ['f_ktm_uny', 'FOTO KARTU TANDA MAHASISWA AKTIF UNY'],
  ['f_kartu_alumni', 'FOTO KARTU TANDA ALUMNI MAHASISWA UNY'],
  ['f_ktm_inv', 'FOTO KARTU TANDA MAHASISWA AKTIF'],
  ['f_undangan', 'DOKUMEN UNDANGAN/INVITASI'],
  ['_folder', 'FOLDER DOKUMEN PESERTA'],
  ['_catatan', 'CATATAN ADMIN']
];

const FILE_SLOTS = {
  pasfoto: { label: 'PASFOTO', name: 'pas foto', need: d => true },
  ktp: { label: 'KTP', name: 'KTP', need: d => true },
  ktm_uny: { label: 'KTM-UNY', name: 'KTM UNY', need: d => d.kategori === 'Mahasiswa Aktif FIKK UNY' },
  kartu_alumni: { label: 'KARTU-ALUMNI', name: 'kartu alumni', need: d => d.kategori === 'Alumni FIKK UNY' },
  ktm_inv: { label: 'KTM-KAMPUS', name: 'KTM kampus asal', need: d => d.inv_jenis === 'Mahasiswa' },
  undangan: { label: 'UNDANGAN', name: 'undangan/invitasi', need: d => !!d.inv_jenis }
};

/* ---------- Web app ---------- */

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle(CONFIG.PAGE_TITLE)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL); // agar bisa disematkan di website IHSR
}

// Dipanggil oleh form yang di-hosting di Vercel (fetch POST, body JSON sebagai text/plain).
function doPost(e) {
  let res;
  try {
    const payload = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    res = submitRegistration(payload);
  } catch (err) {
    res = fail_('Data tidak terbaca. Muat ulang halaman lalu coba lagi.');
  }
  return ContentService.createTextOutput(JSON.stringify(res)).setMimeType(ContentService.MimeType.JSON);
}

/* ---------- Setup (jalankan sekali dari editor) ---------- */

function setup() {
  const sheet = getSheet_();
  DriveApp.getFolderById(CONFIG.FOLDER_ID).getName(); // memicu izin Drive
  if (CONFIG.SEND_CONFIRMATION) MailApp.getRemainingDailyQuota(); // memicu izin email
  const master = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID).getSheets().find(x => x.getSheetId() === CONFIG.MASTER_SHEET_ID);
  Logger.log('Siap. Tab "%s" (%s kolom) dan %s %s.', sheet.getName(), COLUMNS.length, CONFIG.MASTER_SHEET, master ? 'ditemukan' : 'TIDAK ditemukan');
}

function getSheet_() {
  const ss = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
  let sheet = ss.getSheets().find(sh => sh.getSheetId() === CONFIG.SHEET_ID) || ss.getSheetByName(CONFIG.SHEET_NAME);
  if (!sheet) sheet = ss.insertSheet(CONFIG.SHEET_NAME);
  if (sheet.getName() !== CONFIG.SHEET_NAME && !ss.getSheetByName(CONFIG.SHEET_NAME)) sheet.setName(CONFIG.SHEET_NAME);
  if (sheet.getLastRow() <= 1) {
    // Tab baru atau belum berisi data: pasang judul kolom versi terbaru.
    const headers = COLUMNS.map(c => c[1]);
    if (sheet.getMaxColumns() < headers.length) sheet.insertColumnsAfter(sheet.getMaxColumns(), headers.length - sheet.getMaxColumns());
    sheet.getRange(1, 1, 1, sheet.getMaxColumns()).clearContent();
    sheet.getRange(1, 1, 1, headers.length).setValues([headers])
      .setFontWeight('bold').setBackground('#0B2E6B').setFontColor('#ffffff').setWrap(true).setVerticalAlignment('middle');
    sheet.setFrozenRows(1);
    sheet.setFrozenColumns(3);
    sheet.setRowHeight(1, 60);
    sheet.setColumnWidths(1, headers.length, 180);
    const status = SpreadsheetApp.newDataValidation()
      .requireValueInList(['Menunggu verifikasi', 'Perlu perbaikan berkas', 'Terverifikasi', 'Invoice terkirim', 'DP diterima', 'Lunas', 'Dibatalkan'], true)
      .setAllowInvalid(false).build();
    sheet.getRange(2, 3, sheet.getMaxRows() - 1, 1).setDataValidation(status);
  }
  return sheet;
}

// Isi satu baris ringkasan di MASTER_ADMIN (kolom A–D, plus catatan di P).
// Kolom E dst. adalah rumus/isian admin dan tidak disentuh.
function writeMaster_(id, d) {
  const ss = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
  const sh = ss.getSheets().find(x => x.getSheetId() === CONFIG.MASTER_SHEET_ID) || ss.getSheetByName(CONFIG.MASTER_SHEET);
  if (!sh) return 'Tab ' + CONFIG.MASTER_SHEET + ' tidak ditemukan';
  const first = CONFIG.MASTER_FIRST_ROW, n = CONFIG.MASTER_LAST_ROW - first + 1;
  const ab = sh.getRange(first, 1, n, 2).getValues();
  if (ab.some(r => String(r[0]) === id)) return '';
  const i = ab.findIndex(r => !String(r[0]).trim() && !String(r[1]).trim());
  if (i < 0) return 'MASTER_ADMIN penuh (baris ' + first + '–' + CONFIG.MASTER_LAST_ROW + ')';
  const r = first + i;
  // Nilai C dan D sama persis dengan dropdown MASTER_ADMIN dan kunci TARIF_INTERNAL.
  sh.getRange(r, 1, 1, 4).setValues([[id, d.nama, d.kategori, d.paket]]);
  // Status awal untuk dropdown admin: K = Status kategori, M = Verifikasi mutasi bank.
  if (!String(sh.getRange(r, 11).getValue()).trim()) sh.getRange(r, 11).setValue('Menunggu');
  if (!String(sh.getRange(r, 13).getValue()).trim()) sh.getRange(r, 13).setValue('Belum diperiksa');
  const note = 'Web' + (d.inv_jenis ? ' • Invitasi ' + d.inv_jenis : (d.kategori === 'Peserta Umum' ? ' • Umum' : ''));
  if (!String(sh.getRange(r, 16).getValue()).trim()) sh.getRange(r, 16).setValue(note);
  return '';
}

/* ---------- Submit ---------- */

function submitRegistration(payload) {
  try {
    if (!CONFIG.OPEN) return fail_('Pendaftaran sedang ditutup. Hubungi admin IHSR untuk informasi lebih lanjut.');
    if (!payload || typeof payload !== 'object') return fail_('Data tidak terbaca.');
    const raw = payload.fields || {};
    if (clean_(raw.website)) return fail_('Registrasi ditolak.'); // honeypot anti-bot

    const v = validate_(raw);
    if (v.error) return fail_(v.error);
    const d = v.data;

    const files = Array.isArray(payload.files) ? payload.files : [];
    const needed = Object.keys(FILE_SLOTS).filter(k => FILE_SLOTS[k].need(d));
    const bySlot = {};
    files.forEach(f => { if (f && FILE_SLOTS[f.slot]) bySlot[f.slot] = f; });
    for (const slot of needed) {
      const f = bySlot[slot];
      if (!f || !f.data) return fail_('Dokumen ' + FILE_SLOTS[slot].name + ' belum diunggah.');
      if (['image/jpeg', 'image/png', 'application/pdf'].indexOf(f.mime) < 0) return fail_('Format dokumen ' + FILE_SLOTS[slot].name + ' tidak didukung.');
    }

    const lock = LockService.getScriptLock();
    if (!lock.tryLock(30000)) return fail_('Server sedang sibuk. Tunggu sebentar lalu kirim lagi.');
    let id, folder;
    try {
      const sheet = getSheet_();
      const last = sheet.getLastRow();
      const existing = last > 1 ? sheet.getRange(2, 1, last - 1, 4).getValues() : [];

      if (CONFIG.BLOCK_DUPLICATE_EMAIL) {
        const dup = existing.find(r => String(r[3]).toLowerCase() === d.email.toLowerCase() && r[2] !== 'Dibatalkan');
        if (dup) return fail_('Email ini sudah terdaftar dengan nomor ' + dup[0] + '. Untuk koreksi data, hubungi admin IHSR.');
      }

      let max = 0;
      existing.forEach(r => { const n = parseInt(String(r[0]).replace(CONFIG.ID_PREFIX, ''), 10); if (n > max) max = n; });
      id = CONFIG.ID_PREFIX + String(max + 1).padStart(4, '0');

      const parent = DriveApp.getFolderById(CONFIG.FOLDER_ID);
      folder = parent.createFolder(id + ' — ' + d.nama);
      const slug = d.nama.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40).toUpperCase();
      const links = {};
      needed.forEach(slot => {
        const f = bySlot[slot];
        const bytes = Utilities.base64Decode(f.data);
        if (bytes.length > CONFIG.MAX_FILE_BYTES) throw new Error('Dokumen ' + FILE_SLOTS[slot].name + ' melebihi batas ukuran.');
        const ext = f.mime === 'application/pdf' ? '.pdf' : (f.mime === 'image/png' ? '.png' : '.jpg');
        const file = folder.createFile(Utilities.newBlob(bytes, f.mime, id + '_' + FILE_SLOTS[slot].label + '_' + slug + ext));
        links['f_' + slot] = file.getUrl();
      });

      const tz = Session.getScriptTimeZone() || 'Asia/Jakarta';
      const row = COLUMNS.map(([key]) => {
        if (key === '_id') return id;
        if (key === '_ts') return Utilities.formatDate(new Date(), tz, 'dd/MM/yyyy HH:mm:ss');
        if (key === '_status') return 'Menunggu verifikasi';
        if (key === '_tarifkey') return d.kategori + '|' + d.paket;
        if (key === '_folder') return folder.getUrl();
        if (key === '_catatan') return '';
        if (key.indexOf('f_') === 0) return links[key] || '';
        return asText_(d[key]);
      });
      sheet.appendRow(row);
      const masterIssue = writeMaster_(id, d);
      if (masterIssue) sheet.getRange(sheet.getLastRow(), COLUMNS.findIndex(c => c[0] === '_catatan') + 1).setValue('⚠ ' + masterIssue);
      SpreadsheetApp.flush();
    } catch (err) {
      if (folder) { try { folder.setTrashed(true); } catch (e) {} }
      throw err;
    } finally {
      lock.releaseLock();
    }

    notify_(id, d);
    return { ok: true, id: id };
  } catch (err) {
    console.error(err);
    return fail_('Registrasi gagal disimpan: ' + (err && err.message ? err.message : err) + '. Silakan coba lagi.');
  }
}

/* ---------- Validasi ---------- */

function validate_(r) {
  const d = {};
  COLUMNS.forEach(([key]) => { if (key[0] !== '_' && key.indexOf('f_') !== 0) d[key] = clean_(r[key]); });
  const need = (k, label) => { if (!d[k]) throw new Error(label + ' wajib diisi.'); };
  const oneOf = (k, list, label) => { if (list.indexOf(d[k]) < 0) throw new Error(label + ' tidak valid.'); };
  try {
    need('nama', 'Nama lengkap');
    need('email', 'Email');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(d.email)) throw new Error('Format email tidak valid.');
    d.wa = d.wa.replace(/[\s.-]/g, '');
    if (!/^(\+62|62|0)8\d{7,12}$/.test(d.wa)) throw new Error('Nomor WhatsApp tidak valid.');
    oneOf('wa_akun', ['Sudah', 'Belum'], 'Status akun World Athletics');
    if (d.wa_akun === 'Sudah') {
      need('wa_email', 'Email akun World Athletics');
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(d.wa_email)) throw new Error('Format email World Athletics tidak valid.');
    } else d.wa_email = '';
    need('tempat_lahir', 'Tempat lahir');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.tgl_lahir)) throw new Error('Tanggal lahir tidak valid.');
    const [y, m, dd] = d.tgl_lahir.split('-');
    d.tgl_lahir = dd + '/' + m + '/' + y;
    oneOf('jk', ['Laki-laki', 'Perempuan'], 'Jenis kelamin');
    need('kota', 'Kota/kabupaten');
    need('prov', 'Provinsi');

    oneOf('kategori', KATEGORI_FORM, 'Kategori kepesertaan');
    if (d.kategori === 'Invitasi') {
      if (!INVITASI_KE_TARIF[d.inv_jenis]) throw new Error('Jenis invitasi tidak valid.');
      d.kategori = INVITASI_KE_TARIF[d.inv_jenis];
    } else {
      d.inv_jenis = '';
      if (d.kategori === 'Umum') d.kategori = 'Peserta Umum';
    }
    oneOf('paket', PAKET, 'Paket');
    if (d.kategori === 'Mahasiswa Aktif FIKK UNY' && d.paket !== 'Mandiri') throw new Error('Mahasiswa aktif FIKK UNY hanya dapat memilih Paket Mandiri.');
    const keep = {
      'Mahasiswa Aktif FIKK UNY': ['aktif_prodi', 'aktif_nim'],
      'Alumni FIKK UNY': ['alumni_prodi', 'alumni_tahun'],
      'Mahasiswa Invitasi (Kampus Lain)': ['inv_pt', 'inv_prodi', 'inv_nim', 'inv_pic'],
      'Peserta Umum': ['umum_latar']
    };
    Object.keys(keep).forEach(k => { if (k !== d.kategori) keep[k].forEach(f => d[f] = ''); });
    if (d.kategori === 'Mahasiswa Aktif FIKK UNY') { need('aktif_prodi', 'Program studi'); need('aktif_nim', 'NIM'); }
    if (d.kategori === 'Alumni FIKK UNY') {
      need('alumni_prodi', 'Program studi asal');
      const t = parseInt(d.alumni_tahun, 10);
      if (!(t >= 1960 && t <= new Date().getFullYear())) throw new Error('Tahun lulus tidak valid.');
    }
    if (d.kategori === 'Mahasiswa Invitasi (Kampus Lain)') { need('inv_pt', 'Perguruan tinggi asal'); need('inv_prodi', 'Program studi'); need('inv_nim', 'NIM'); need('inv_pic', 'Kontak invitasi'); }
    if (d.kategori === 'Peserta Umum') need('umum_latar', 'Latar belakang');

    need('pengalaman', 'Pengalaman sebagai pelatih/atlet');
    need('spesialisasi', 'Spesialisasi utama');
    oneOf('jersey', SIZES, 'Ukuran jersey');
    oneOf('polo', SIZES, 'Ukuran polo');
    if (d.paket === 'Lengkap') need('penginapan', 'Kebutuhan penginapan'); else d.penginapan = '';
    oneOf('akses', ['Tidak', 'Ya'], 'Dukungan akses');
    if (d.akses === 'Ya') need('akses_ket', 'Keterangan dukungan akses'); else d.akses_ket = '';

    ['ok_data', 'ok_ketentuan', 'ok_privasi', 'ok_cecs', 'ok_komitmen', 'publikasi'].forEach(k => { if (d[k] !== 'Ya' && d[k] !== 'Bersedia') throw new Error('Seluruh pernyataan peserta wajib disetujui.'); });
    d.publikasi = 'Bersedia';
    return { data: d };
  } catch (e) {
    return { error: e.message };
  }
}

/* ---------- Email ---------- */

function notify_(id, d) {
  try {
    if (CONFIG.SEND_CONFIRMATION) {
      const h = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
      const html =
        '<div style="font-family:Arial,sans-serif;color:#0a1528;max-width:560px">' +
        '<div style="background:#0B2E6B;color:#fff;padding:20px 24px;border-radius:10px 10px 0 0">' +
        '<div style="font-size:12px;letter-spacing:2px;color:#80bcff;font-weight:bold">IN HOUSE SPORTS RESEARCH</div>' +
        '<div style="font-size:22px;font-weight:bold;margin-top:6px">Registrasi Diterima</div></div>' +
        '<div style="border:1px solid #dbe5ef;border-top:0;padding:20px 24px;border-radius:0 0 10px 10px">' +
        '<p>Halo ' + h(d.nama) + ',</p>' +
        '<p>Terima kasih telah mendaftar <b>World Athletics CECS Level I Yogyakarta 2027</b>.</p>' +
        '<p style="font-size:13px;color:#5c6c82;margin:0">Nomor registrasi</p>' +
        '<p style="font-size:26px;font-weight:bold;color:#1E7BFF;margin:2px 0 14px">' + h(id) + '</p>' +
        '<p style="margin:0">Kategori: ' + h(d.inv_jenis ? 'Invitasi — ' + d.inv_jenis : (d.kategori === 'Peserta Umum' ? 'Umum' : d.kategori)) + '<br>Paket: ' + h(d.paket) + '</p>' +
        '<p><b>Langkah berikutnya</b><br>1. Panitia memverifikasi kategori dan dokumen.<br>2. Kamu menerima informasi biaya dan invoice.<br>3. Bayar DP 50% lalu konfirmasi pembayaran.<br>4. Pelunasan paling lambat H-2 briefing.</p>' +
        '<p style="font-size:12px;color:#5c6c82">Status resmi kepesertaan berlaku setelah verifikasi panitia dan pembayaran tercatat. Email ini dikirim otomatis.</p>' +
        '</div></div>';
      const opt = { to: d.email, subject: 'Registrasi Diterima — ' + id + ' | CECS Level I 2027', htmlBody: html, name: 'IHSR — CECS Level I 2027' };
      if (CONFIG.REPLY_TO) opt.replyTo = CONFIG.REPLY_TO;
      MailApp.sendEmail(opt);
    }
    if (CONFIG.ADMIN_EMAIL) {
      MailApp.sendEmail(CONFIG.ADMIN_EMAIL, '[CECS27] Registrasi baru ' + id + ' — ' + d.nama,
        d.nama + '\n' + d.kategori + ' | Paket ' + d.paket + '\nWA: ' + d.wa + '\n\nBuka tab ' + CONFIG.MASTER_SHEET + ' / ' + CONFIG.SHEET_NAME + ' untuk verifikasi.');
    }
  } catch (e) {
    console.warn('Email gagal: ' + e); // registrasi tetap tersimpan
  }
}

/* ---------- Helper ---------- */

function clean_(v) { return v == null ? '' : String(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, 2000); }
function fail_(msg) { return { ok: false, error: msg }; }
// Simpan sebagai teks: mencegah nol di depan hilang dan mencegah formula injection.
function asText_(v) {
  const s = v == null ? '' : String(v);
  if (!s) return '';
  if (/^[=+\-@]/.test(s) || /^\d/.test(s) || /^\+/.test(s)) return "'" + s;
  return s;
}
