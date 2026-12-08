/**
 * IHSR — World Athletics CECS Level I Yogyakarta 2027
 * Registrasi web → Google Sheets + Drive, verifikasi admin, email, dan pembayaran.
 *
 * Alur:
 *  01 Formulir terkirim            → REGISTRASI_WEB (data lengkap) + MASTER_ADMIN (ringkasan), dokumen ke Drive
 *  02 Verifikasi data oleh panitia → admin isi VERIFIKASI DATA DIRI + Catatan, lalu menu "① Kirim Email Registrasi"
 *  03 Informasi biaya & invoice    → ada di email registrasi (tombol Unggah Bukti DP)
 *  04 Bayar DP 50% + konfirmasi    → bukti masuk folder BUKTI PEMBAYARAN + PEMBAYARAN_WEB; admin isi VERIFIKASI DP,
 *                                     lalu menu "② Kirim Email Verifikasi Mutasi DP" (tombol Unggah Bukti Pelunasan)
 *  05 Pelunasan maks. H-2 briefing → pengingat otomatis 16 Feb 2027; bukti masuk folder BUKTI PELUNASAN;
 *                                     admin isi VERIFIKASI PELUNASAN, lalu menu "③ Kirim Email Konfirmasi Lunas"
 *
 * Setelah menempel kode ini: jalankan setup() sekali, lalu Terapkan → Kelola deployment → Edit → Versi baru.
 */

const CONFIG = {
  SPREADSHEET_ID: '1VzZRQ_W5zF2qE6ckMYFIgYfSF5TCdjWoe9z4SIp2MGA',
  FOLDER_ID: '1wBABieXnfSRP4yClz-dAxOXE722SudtiaJR009Bt1XShtYQWtd_HHZ3opl5M3B4pX2y6wIZ7', // dokumen registrasi (subfolder per peserta)
  FOLDER_DP_ID: '19bZpyFrP1n9qmgyzba3WcfFGb8iwpGQc',         // BUKTI PEMBAYARAN (DP)
  FOLDER_PELUNASAN_ID: '1JzDCzAfQpOFVKM8xJMsTd7CTHmoOp6lY',  // BUKTI PELUNASAN
  SHEET_ID: 1331300996, SHEET_NAME: 'REGISTRASI_WEB',
  MASTER_SHEET_ID: 121352198, MASTER_SHEET: 'MASTER_ADMIN',
  MASTER_FIRST_ROW: 2, MASTER_LAST_ROW: 151,
  PAY_SHEET: 'PEMBAYARAN_WEB',
  ID_PREFIX: 'CECS27-',
  INVOICE_PREFIX: 'INV/IHSR/CECS27/',
  SITE_URL: 'https://inhouse-cecs-1.vercel.app',
  LOGO_URL: 'https://inhouse-cecs-1.vercel.app/assets/ihsr-logo-email.png',
  BANK: { nama: 'Bank BRI', norek: '747601012670534', atasNama: 'Baskoro Bisma Yoga' },
  DEADLINE_PELUNASAN: '16 Februari 2027',
  REMINDER_AT: '2027-02-16T08:00:00+07:00', // waktu kirim pengingat pelunasan otomatis
  EVENT_NAME: 'World Athletics CECS Level I Yogyakarta 2027',
  EVENT_DATE: '20–23 Maret 2027 · Yogyakarta',
  OPEN: true,                 // false = tutup pendaftaran
  OPEN_PAYMENT: true,         // false = tutup unggah bukti bayar
  SEND_RECEIPT: true,         // email "Registrasi Diterima" otomatis saat formulir terkirim
  ADMIN_EMAIL: '',            // isi jika admin ingin notifikasi registrasi & bukti bayar baru
  REPLY_TO: '',               // alamat balasan email peserta (kosong = akun pemilik script)
  SENDER_NAME: 'IHSR — CECS Level I 2027',
  BLOCK_DUPLICATE_EMAIL: true,
  MAX_FILE_BYTES: 6 * 1024 * 1024,
  PAGE_TITLE: 'Registrasi — World Athletics CECS Level I Yogyakarta 2027 | IHSR'
};

const KATEGORI_FORM = ['Mahasiswa Aktif FIKK UNY', 'Alumni FIKK UNY', 'Invitasi', 'Umum'];
const INVITASI_KE_TARIF = { Mahasiswa: 'Mahasiswa Invitasi (Kampus Lain)', Umum: 'Peserta Umum' };
const PAKET = ['Mandiri', 'Lengkap'];
const SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL'];
const VERIF = ['Terverifikasi', 'Gagal Terverifikasi'];
const RAW_STATUS = ['Menunggu verifikasi', 'Data terverifikasi', 'Gagal terverifikasi', 'DP terverifikasi', 'Lunas', 'Dibatalkan'];

// Kolom tab REGISTRASI_WEB (urutan jangan diubah: tab sudah berisi data).
const COLUMNS = [
  ['_id', 'ID REGISTRASI'], ['_ts', 'Cap waktu'], ['_status', 'STATUS VERIFIKASI (admin)'],
  ['email', 'Alamat Email'], ['nama', 'NAMA LENGKAP SESUAI IDENTITAS'], ['wa', 'NOMOR WHATSAPP AKTIF'],
  ['wa_akun', 'Apakah sudah memiliki akun World Athletics?'], ['wa_email', 'ALAMAT EMAIL WORLD ATHLETICS'],
  ['tgl_lahir', 'TANGGAL LAHIR'], ['tempat_lahir', 'TEMPAT LAHIR'], ['jk', 'JENIS KELAMIN'],
  ['kota', 'KOTA/KABUPATEN DOMISILI'], ['prov', 'PROVINSI DOMISILI'], ['kategori', 'KATEGORI KEPESERTAAN'],
  ['inv_jenis', 'JENIS INVITASI (Mahasiswa/Umum; kosong = bukan invitasi)'], ['paket', 'PILIHAN PAKET'],
  ['_tarifkey', 'KUNCI TARIF (Kategori|Paket)'],
  ['aktif_prodi', 'Program studi di UNY (mahasiswa aktif)'], ['aktif_nim', 'NIM mahasiswa aktif UNY'],
  ['alumni_prodi', 'Program studi asal UNY (alumni)'], ['alumni_tahun', 'Tahun lulus UNY'],
  ['inv_pt', 'Nama perguruan tinggi asal (invitasi)'], ['inv_prodi', 'Program studi/jurusan (invitasi)'],
  ['inv_nim', 'NIM/nomor mahasiswa (invitasi)'], ['inv_pic', 'Dosen/koordinator/kontak yang menyampaikan invitasi'],
  ['umum_latar', 'LATAR BELAKANG (peserta umum)'],
  ['klub', 'Klub/instansi tempat melatih atau beraktivitas (jika ada)'], ['pengalaman', 'Pengalaman sebagai pelatih/atlet'],
  ['spesialisasi', 'Spesialisasi/nomor atletik utama'], ['spes_lain', 'NOMOR SPESIALISASI LAIN (opsional)'],
  ['jersey', 'Ukuran jersey'], ['polo', 'Ukuran polo'],
  ['penginapan', 'Kebutuhan penginapan (khusus peserta Paket Lengkap)'],
  ['akses', 'Apakah memerlukan dukungan akses saat pelatihan?'], ['akses_ket', 'Keterangan dukungan akses'],
  ['ok_data', 'Saya menyatakan data pendaftaran ini benar dan dapat diverifikasi panitia.'],
  ['ok_ketentuan', 'Saya telah membaca dan menyetujui ketentuan kepesertaan, DP 50%, pelunasan H-2 briefing, serta kebijakan refund Model B.'],
  ['ok_privasi', 'Saya memahami data digunakan terbatas untuk pendaftaran, pembelajaran, penerbitan sertifikat jika memenuhi syarat, dan administrasi kegiatan.'],
  ['ok_cecs', 'Saya menyatakan kesediaan penuh untuk mematuhi seluruh regulasi, kode etik, dan kurikulum yang ditetapkan dalam World Athletics Coaching Education and Certification System (CECS) Level 1.'],
  ['ok_komitmen', 'Saya berkomitmen untuk mengikuti seluruh rangkaian kegiatan secara disiplin, menjaga profesionalisme, dan menerima segala keputusan yang ditetapkan oleh instruktur serta penyelenggara demi integritas kepelatihan atletik dunia.'],
  ['publikasi', 'Apakah Anda bersedia foto/video kegiatan yang memuat diri Anda digunakan sebagai dokumentasi publikasi IHSR?'],
  ['f_pasfoto', 'PAS FOTO 3x4'], ['f_ktp', 'KARTU TANDA PENDUDUK (KTP)'],
  ['f_ktm_uny', 'FOTO KARTU TANDA MAHASISWA AKTIF UNY'], ['f_kartu_alumni', 'FOTO KARTU TANDA ALUMNI MAHASISWA UNY'],
  ['f_ktm_inv', 'FOTO KARTU TANDA MAHASISWA AKTIF'], ['f_undangan', 'DOKUMEN UNDANGAN/INVITASI'],
  ['_folder', 'FOLDER DOKUMEN PESERTA'], ['_catatan', 'CATATAN ADMIN']
];
const RAW_IDX = {}; COLUMNS.forEach(([k], i) => RAW_IDX[k] = i);

// Nama berkas: "<Nama Peserta>_<Jenis Dokumen>"
const FILE_SLOTS = {
  pasfoto: { label: 'Pas Foto', need: d => true },
  ktp: { label: 'KTP', need: d => true },
  ktm_uny: { label: 'KTM UNY', need: d => d.kategori === 'Mahasiswa Aktif FIKK UNY' },
  kartu_alumni: { label: 'Kartu Alumni', need: d => d.kategori === 'Alumni FIKK UNY' },
  ktm_inv: { label: 'KTM Kampus Asal', need: d => d.inv_jenis === 'Mahasiswa' },
  undangan: { label: 'Dokumen Undangan', need: d => !!d.inv_jenis }
};

// MASTER_ADMIN: kolom lama (dicari lewat judul) + kolom alur verifikasi yang ditambahkan setup().
const MASTER_BASE = {
  id: 'ID / No Reg', nama: 'Nama peserta', kategori: 'Kategori (valid)', paket: 'Paket (valid)',
  harga: 'Harga paket (otomatis)', dpmin: 'DP minimum (otomatis)', dpMasuk: 'DP masuk (verifikasi)',
  lunasMasuk: 'Pelunasan paket diterima', total: 'Total diterima', sisa: 'Sisa tagihan',
  statKat: 'Status kategori (admin)', statNom: 'Status nominal', mutasi: 'Verifikasi mutasi bank',
  statPeserta: 'Status kepesertaan', invoice: 'No invoice', catatan: 'PIC / catatan'
};
const MASTER_EXTRA = [
  ['email', 'Email peserta', 'kontak'], ['wa', 'WhatsApp peserta', 'kontak'], ['folder', 'Folder dokumen', 'kontak'],
  ['vData', 'VERIFIKASI DATA DIRI', 'reg'], ['cData', 'Catatan Verifikasi', 'reg'], ['eReg', 'Email Registrasi', 'reg'],
  ['dpBukti', 'Bukti DP', 'dp'], ['dpNominal', 'Nominal DP (dilaporkan)', 'dp'], ['dpTgl', 'Tanggal transfer DP', 'dp'],
  ['vDp', 'VERIFIKASI DP', 'dp'], ['cDp', 'Catatan Verifikasi DP', 'dp'], ['eDp', 'Email Verifikasi Mutasi', 'dp'],
  ['lBukti', 'Bukti Pelunasan', 'lunas'], ['lNominal', 'Nominal Pelunasan (dilaporkan)', 'lunas'], ['lTgl', 'Tanggal transfer Pelunasan', 'lunas'],
  ['vLunas', 'VERIFIKASI PELUNASAN', 'lunas'], ['cLunas', 'Catatan Verifikasi Pelunasan', 'lunas'], ['eLunas', 'Email Konfirmasi Lunas', 'lunas'],
  ['eReminder', 'Reminder Pelunasan 16 Feb', 'lunas'], ['token', 'Token link (jangan diubah)', 'sys']
];
const GROUP_COLOR = { kontak: '#e2e8f0', reg: '#dbeafe', dp: '#fef3c7', lunas: '#dcfce7', sys: '#eeeeee' };
const PAY_COLUMNS = ['Cap waktu', 'ID Registrasi', 'Nama peserta', 'Tahap', 'Nominal transfer', 'Tanggal transfer',
  'Nama pemilik rekening', 'Bank/kanal pengirim', '4 digit terakhir rekening', 'Bukti', 'Pernyataan rekening resmi',
  'Pernyataan verifikasi panitia', 'Email peserta'];

/* =====================================================================
 * Web app
 * ===================================================================== */

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.action === 'info') return json_(paymentInfo_(p));
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle(CONFIG.PAGE_TITLE)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function doPost(e) {
  let res;
  try {
    const payload = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    res = payload.action === 'payment' ? submitPayment(payload) : submitRegistration(payload);
  } catch (err) {
    res = fail_('Data tidak terbaca. Muat ulang halaman lalu coba lagi.');
  }
  return json_(res);
}

/* =====================================================================
 * Setup (jalankan sekali, aman dijalankan ulang)
 * ===================================================================== */

function setup() {
  const ss = ss_();
  const raw = getSheet_();
  const master = masterSheet_(ss);
  if (!master) throw new Error('Tab MASTER_ADMIN tidak ditemukan.');
  const m = ensureMasterColumns_(master);
  ensurePaySheet_(ss);
  // Status di REGISTRASI_WEB kini mengikuti MASTER_ADMIN.
  raw.getRange(1, 3).setValue('STATUS (otomatis dari MASTER_ADMIN)');
  raw.getRange(2, 3, raw.getMaxRows() - 1, 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(RAW_STATUS, true).setAllowInvalid(true).build());
  const filled = backfillMaster_(ss, master, m);
  // Izin layanan
  [CONFIG.FOLDER_ID, CONFIG.FOLDER_DP_ID, CONFIG.FOLDER_PELUNASAN_ID].forEach(id => DriveApp.getFolderById(id).getName());
  MailApp.getRemainingDailyQuota();
  // Pengingat pelunasan otomatis
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'kirimReminderPelunasan').forEach(t => ScriptApp.deleteTrigger(t));
  const at = new Date(CONFIG.REMINDER_AT);
  let reminder = 'tidak dijadwalkan (tanggal sudah lewat)';
  if (at > new Date()) { ScriptApp.newTrigger('kirimReminderPelunasan').timeBased().at(at).create(); reminder = 'dijadwalkan ' + CONFIG.REMINDER_AT; }
  const msg = 'Setup selesai.\n• Kolom alur verifikasi di MASTER_ADMIN siap.\n• Tab ' + CONFIG.PAY_SHEET + ' siap.\n• ' + filled +
    ' baris peserta dilengkapi email/WA/token.\n• Pengingat pelunasan ' + reminder + '.\n\nMenu "IHSR CECS" muncul setelah spreadsheet dimuat ulang.';
  Logger.log(msg);
  try { SpreadsheetApp.getUi().alert(msg); } catch (e) { /* dijalankan dari editor */ }
}

function onOpen() {
  SpreadsheetApp.getUi().createMenu('IHSR CECS')
    .addItem('① Kirim Email Registrasi (baris terpilih)', 'menuEmailRegistrasi')
    .addItem('② Kirim Email Verifikasi Mutasi DP (baris terpilih)', 'menuEmailMutasi')
    .addItem('③ Kirim Email Konfirmasi Lunas (baris terpilih)', 'menuEmailLunas')
    .addSeparator()
    .addItem('Kirim Reminder Pelunasan sekarang', 'menuReminderSekarang')
    .addItem('Setup / perbarui kolom', 'setup')
    .addToUi();
}

// Saat admin memilih status verifikasi: sinkronkan kolom lama MASTER_ADMIN agar rumus tetap bekerja.
function onEdit(e) {
  try {
    const sh = e.range.getSheet();
    if (sh.getSheetId() !== CONFIG.MASTER_SHEET_ID) return;
    const m = masterMap_(sh);
    const c1 = e.range.getColumn(), c2 = e.range.getLastColumn();
    if (![m.vData, m.vDp, m.vLunas].some(c => c && c >= c1 && c <= c2)) return;
    for (let r = Math.max(2, e.range.getRow()); r <= e.range.getLastRow(); r++) syncVerifikasi_(e.source, sh, m, r);
  } catch (err) { console.warn(err); }
}

function syncVerifikasi_(ss, sh, m, row) {
  const r = readMasterRow_(sh, m, row);
  if (!String(r.id || '').trim()) return;
  if (m.statKat) sh.getRange(row, m.statKat).setValue(r.vData === 'Terverifikasi' ? 'Valid' : r.vData === 'Gagal Terverifikasi' ? 'Perlu perbaikan' : 'Menunggu');
  if (m.mutasi) sh.getRange(row, m.mutasi).setValue(r.vDp === 'Terverifikasi' ? 'Cocok di rekening' : r.vDp === 'Gagal Terverifikasi' ? 'Tidak cocok' : 'Belum diperiksa');
  if (m.dpMasuk && r.vDp === 'Terverifikasi' && r.dpMasuk === '' && toNum_(r.dpNominal) > 0) sh.getRange(row, m.dpMasuk).setValue(toNum_(r.dpNominal));
  if (m.lunasMasuk && r.vLunas === 'Terverifikasi' && r.lunasMasuk === '' && toNum_(r.lNominal) > 0) sh.getRange(row, m.lunasMasuk).setValue(toNum_(r.lNominal));
  syncRawStatus_(ss, String(r.id).trim(), r);
}

function syncRawStatus_(ss, id, r) {
  const status = r.vLunas === 'Terverifikasi' ? 'Lunas' : r.vDp === 'Terverifikasi' ? 'DP terverifikasi'
    : r.vData === 'Terverifikasi' ? 'Data terverifikasi' : r.vData === 'Gagal Terverifikasi' ? 'Gagal terverifikasi' : 'Menunggu verifikasi';
  const raw = sheetById_(ss, CONFIG.SHEET_ID, CONFIG.SHEET_NAME);
  if (!raw || raw.getLastRow() < 2) return;
  const ids = raw.getRange(2, 1, raw.getLastRow() - 1, 1).getValues();
  const i = ids.findIndex(x => String(x[0]).trim() === id);
  if (i >= 0) raw.getRange(i + 2, 3).setValue(status);
}

/* =====================================================================
 * Registrasi
 * ===================================================================== */

function submitRegistration(payload) {
  try {
    if (!CONFIG.OPEN) return fail_('Pendaftaran sedang ditutup. Hubungi admin IHSR untuk informasi lebih lanjut.');
    if (!payload || typeof payload !== 'object') return fail_('Data tidak terbaca.');
    const input = payload.fields || {};
    if (clean_(input.website)) return fail_('Registrasi ditolak.'); // honeypot

    const v = validate_(input);
    if (v.error) return fail_(v.error);
    const d = v.data;

    const files = Array.isArray(payload.files) ? payload.files : [];
    const needed = Object.keys(FILE_SLOTS).filter(k => FILE_SLOTS[k].need(d));
    const bySlot = {};
    files.forEach(f => { if (f && FILE_SLOTS[f.slot]) bySlot[f.slot] = f; });
    for (const slot of needed) {
      const f = bySlot[slot];
      if (!f || !f.data) return fail_('Dokumen ' + FILE_SLOTS[slot].label + ' belum diunggah.');
      if (!okMime_(f.mime)) return fail_('Format dokumen ' + FILE_SLOTS[slot].label + ' tidak didukung.');
    }

    const lock = LockService.getScriptLock();
    if (!lock.tryLock(30000)) return fail_('Server sedang sibuk. Tunggu sebentar lalu kirim lagi.');
    let id, folder, token;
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

      folder = DriveApp.getFolderById(CONFIG.FOLDER_ID).createFolder(id + ' — ' + safeName_(d.nama));
      const links = {};
      needed.forEach(slot => {
        const f = bySlot[slot];
        const bytes = Utilities.base64Decode(f.data);
        if (bytes.length > CONFIG.MAX_FILE_BYTES) throw new Error('Dokumen ' + FILE_SLOTS[slot].label + ' melebihi batas ukuran.');
        const file = folder.createFile(Utilities.newBlob(bytes, f.mime, safeName_(d.nama) + '_' + FILE_SLOTS[slot].label + ext_(f.mime)));
        links['f_' + slot] = file.getUrl();
      });

      const row = COLUMNS.map(([key]) => {
        if (key === '_id') return id;
        if (key === '_ts') return now_('dd/MM/yyyy HH:mm:ss');
        if (key === '_status') return 'Menunggu verifikasi';
        if (key === '_tarifkey') return d.kategori + '|' + d.paket;
        if (key === '_folder') return folder.getUrl();
        if (key === '_catatan') return '';
        if (key.indexOf('f_') === 0) return links[key] || '';
        return asText_(d[key]);
      });
      sheet.appendRow(row);
      token = newToken_();
      const issue = writeMaster_(id, d, folder.getUrl(), token);
      if (issue) sheet.getRange(sheet.getLastRow(), RAW_IDX._catatan + 1).setValue('⚠ ' + issue);
      SpreadsheetApp.flush();
    } catch (err) {
      if (folder) { try { folder.setTrashed(true); } catch (e2) {} }
      throw err;
    } finally {
      lock.releaseLock();
    }

    try {
      if (CONFIG.SEND_RECEIPT) sendMail_(d.email, 'Registrasi Diterima — ' + id + ' | CECS Level I 2027', emailReceipt_(id, d));
      if (CONFIG.ADMIN_EMAIL) MailApp.sendEmail(CONFIG.ADMIN_EMAIL, '[CECS27] Registrasi baru ' + id + ' — ' + d.nama,
        d.nama + '\n' + kategoriLabel_(d.kategori, d.inv_jenis) + ' | Paket ' + d.paket + '\nWA: ' + d.wa + '\n\nVerifikasi di tab MASTER_ADMIN.');
    } catch (e3) { console.warn('Email gagal: ' + e3); }
    return { ok: true, id: id };
  } catch (err) {
    console.error(err);
    return fail_('Registrasi gagal disimpan: ' + (err && err.message ? err.message : err) + '. Silakan coba lagi.');
  }
}

function writeMaster_(id, d, folderUrl, token) {
  const ss = ss_();
  const sh = masterSheet_(ss);
  if (!sh) return 'Tab MASTER_ADMIN tidak ditemukan';
  const m = masterMap_(sh);
  if (findMasterRow_(sh, m, id)) return '';
  const first = CONFIG.MASTER_FIRST_ROW, n = CONFIG.MASTER_LAST_ROW - first + 1;
  const ab = sh.getRange(first, m.id || 1, n, 2).getValues();
  const i = ab.findIndex(r => !String(r[0]).trim() && !String(r[1]).trim());
  if (i < 0) return 'MASTER_ADMIN penuh (baris ' + first + '–' + CONFIG.MASTER_LAST_ROW + ')';
  const r = first + i;
  const set = (k, v) => { if (m[k]) sh.getRange(r, m[k]).setValue(v); };
  set('id', id); set('nama', d.nama); set('kategori', d.kategori); set('paket', d.paket);
  set('statKat', 'Menunggu'); set('mutasi', 'Belum diperiksa');
  set('catatan', 'Web' + (d.inv_jenis ? ' • Invitasi ' + d.inv_jenis : (d.kategori === 'Peserta Umum' ? ' • Umum' : '')));
  set('email', d.email); set('wa', asText_(d.wa)); set('folder', folderUrl); set('token', token);
  return '';
}

function validate_(r) {
  const d = {};
  COLUMNS.forEach(([key]) => { if (key[0] !== '_' && key.indexOf('f_') !== 0) d[key] = clean_(r[key]); });
  const need = (k, label) => { if (!d[k]) throw new Error(label + ' wajib diisi.'); };
  const oneOf = (k, list, label) => { if (list.indexOf(d[k]) < 0) throw new Error(label + ' tidak valid.'); };
  try {
    need('nama', 'Nama lengkap');
    need('email', 'Email');
    if (!isEmail_(d.email)) throw new Error('Format email tidak valid.');
    d.wa = d.wa.replace(/[\s.-]/g, '');
    if (!/^(\+62|62|0)8\d{7,12}$/.test(d.wa)) throw new Error('Nomor WhatsApp tidak valid.');
    oneOf('wa_akun', ['Sudah', 'Belum'], 'Status akun World Athletics');
    if (d.wa_akun === 'Sudah') { need('wa_email', 'Email akun World Athletics'); if (!isEmail_(d.wa_email)) throw new Error('Format email World Athletics tidak valid.'); }
    else d.wa_email = '';
    need('tempat_lahir', 'Tempat lahir');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.tgl_lahir)) throw new Error('Tanggal lahir tidak valid.');
    const [y, mo, dd] = d.tgl_lahir.split('-');
    d.tgl_lahir = dd + '/' + mo + '/' + y;
    oneOf('jk', ['Laki-laki', 'Perempuan'], 'Jenis kelamin');
    need('kota', 'Kota/kabupaten');
    need('prov', 'Provinsi');
    oneOf('kategori', KATEGORI_FORM, 'Kategori kepesertaan');
    if (d.kategori === 'Invitasi') {
      if (!INVITASI_KE_TARIF[d.inv_jenis]) throw new Error('Jenis invitasi tidak valid.');
      d.kategori = INVITASI_KE_TARIF[d.inv_jenis];
    } else { d.inv_jenis = ''; if (d.kategori === 'Umum') d.kategori = 'Peserta Umum'; }
    oneOf('paket', PAKET, 'Paket');
    if (d.kategori === 'Mahasiswa Aktif FIKK UNY' && d.paket !== 'Mandiri') throw new Error('Mahasiswa aktif FIKK UNY hanya dapat memilih Paket Mandiri.');
    const keep = {
      'Mahasiswa Aktif FIKK UNY': ['aktif_prodi', 'aktif_nim'], 'Alumni FIKK UNY': ['alumni_prodi', 'alumni_tahun'],
      'Mahasiswa Invitasi (Kampus Lain)': ['inv_pt', 'inv_prodi', 'inv_nim', 'inv_pic'], 'Peserta Umum': ['umum_latar']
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
    ['ok_data', 'ok_ketentuan', 'ok_privasi', 'ok_cecs', 'ok_komitmen', 'publikasi'].forEach(k => {
      if (d[k] !== 'Ya' && d[k] !== 'Bersedia') throw new Error('Seluruh pernyataan peserta wajib disetujui.');
    });
    d.publikasi = 'Bersedia';
    return { data: d };
  } catch (e) {
    return { error: e.message };
  }
}

/* =====================================================================
 * Pembayaran: info untuk halaman /bayar + unggah bukti DP / pelunasan
 * ===================================================================== */

function paymentInfo_(p) {
  try {
    const ctx = payContext_(p.id, p.k, p.t);
    if (ctx.error) return fail_(ctx.error);
    const { r, raw, tahap, gate } = ctx;
    return {
      ok: true, id: r.id, nama: r.nama, kategori: kategoriLabel_(r.kategori, raw.inv_jenis), paket: r.paket,
      invoice: String(r.invoice || ''), harga: toNum_(r.harga), dpmin: toNum_(r.dpmin), diterima: toNum_(r.total), sisa: toNum_(r.sisa),
      tahap: tahap, allowed: gate.allowed, message: gate.message, pending: gate.pending,
      bank: CONFIG.BANK, deadline: CONFIG.DEADLINE_PELUNASAN, open: CONFIG.OPEN_PAYMENT
    };
  } catch (err) {
    return fail_('Data pembayaran tidak dapat dimuat. Coba lagi beberapa saat.');
  }
}

function payContext_(id, token, tahap) {
  id = clean_(id).toUpperCase(); token = clean_(token); tahap = clean_(tahap);
  if (!id || !token) return { error: 'Link tidak lengkap. Buka tombol unggah dari email IHSR.' };
  if (tahap !== 'dp' && tahap !== 'pelunasan') return { error: 'Jenis pembayaran tidak dikenal.' };
  const ss = ss_();
  const sh = masterSheet_(ss);
  const m = masterMap_(sh);
  const row = findMasterRow_(sh, m, id);
  if (!row) return { error: 'Nomor registrasi tidak ditemukan.' };
  const r = readMasterRow_(sh, m, row);
  if (!r.token || String(r.token) !== token) return { error: 'Link tidak valid atau sudah diganti. Gunakan tombol dari email terbaru.' };
  const raw = rawById_(ss, id) || {};
  return { ss, sh, m, row, r, raw, tahap, gate: payGate_(r, tahap) };
}

function payGate_(r, tahap) {
  if (r.vLunas === 'Terverifikasi') return { allowed: false, message: 'Pembayaran kamu sudah lunas dan terverifikasi. Terima kasih!' };
  if (tahap === 'dp') {
    if (r.vData !== 'Terverifikasi') return { allowed: false, message: 'Data registrasi kamu belum terverifikasi panitia.' };
    if (r.vDp === 'Terverifikasi') return { allowed: false, message: 'DP kamu sudah terverifikasi. Gunakan tombol Unggah Bukti Pelunasan dari email verifikasi mutasi.' };
    return { allowed: true, pending: !!r.dpBukti && !r.vDp, message: '' };
  }
  if (r.vDp !== 'Terverifikasi') return { allowed: false, message: 'Pelunasan dapat diunggah setelah DP terverifikasi panitia.' };
  if (toNum_(r.sisa) <= 0) return { allowed: false, message: 'Tidak ada sisa tagihan. Pembayaran kamu sudah memenuhi harga paket.' };
  return { allowed: true, pending: !!r.lBukti && !r.vLunas, message: '' };
}

function submitPayment(payload) {
  try {
    if (!CONFIG.OPEN_PAYMENT) return fail_('Unggah bukti pembayaran sedang ditutup. Hubungi admin IHSR.');
    const f = payload.fields || {};
    const nominal = parseInt(String(f.nominal || '').replace(/\D/g, ''), 10);
    if (!(nominal >= 1000 && nominal <= 100000000)) return fail_('Nominal transfer tidak valid.');
    const tgl = clean_(f.tgl);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tgl)) return fail_('Tanggal transfer tidak valid.');
    const pemilik = clean_(f.pemilik), bank = clean_(f.bank), digit = clean_(f.digit4);
    if (!pemilik) return fail_('Nama pemilik rekening wajib diisi.');
    if (!bank) return fail_('Bank/kanal pengirim wajib diisi.');
    if (digit && !/^\d{4}$/.test(digit)) return fail_('4 digit terakhir rekening harus 4 angka.');
    if (f.ok1 !== 'Ya' || f.ok2 !== 'Ya') return fail_('Kedua pernyataan wajib disetujui.');
    const file = payload.file || {};
    if (!file.data || !okMime_(file.mime)) return fail_('Bukti transfer wajib diunggah (JPG, PNG, atau PDF).');

    const lock = LockService.getScriptLock();
    if (!lock.tryLock(30000)) return fail_('Server sedang sibuk. Tunggu sebentar lalu kirim lagi.');
    try {
      const ctx = payContext_(payload.id, payload.k, payload.tahap);
      if (ctx.error) return fail_(ctx.error);
      const { ss, sh, m, row, r, tahap, gate } = ctx;
      if (!gate.allowed) return fail_(gate.message);
      const bytes = Utilities.base64Decode(file.data);
      if (bytes.length > CONFIG.MAX_FILE_BYTES) return fail_('Ukuran bukti melebihi 6 MB.');
      const isDp = tahap === 'dp';
      const folder = DriveApp.getFolderById(isDp ? CONFIG.FOLDER_DP_ID : CONFIG.FOLDER_PELUNASAN_ID);
      const base = r.id + '_' + safeName_(r.nama) + '_' + (isDp ? 'Bukti DP' : 'Bukti Pelunasan');
      const name = uniqueName_(folder, base, ext_(file.mime));
      const saved = folder.createFile(Utilities.newBlob(bytes, file.mime, name));
      const [y, mo, d] = tgl.split('-');
      const tglText = d + '/' + mo + '/' + y;
      const set = (k, v) => { if (m[k]) sh.getRange(row, m[k]).setValue(v); };
      if (isDp) { set('dpBukti', saved.getUrl()); set('dpNominal', nominal); set('dpTgl', "'" + tglText); if (r.vDp) set('vDp', ''); }
      else { set('lBukti', saved.getUrl()); set('lNominal', nominal); set('lTgl', "'" + tglText); if (r.vLunas) set('vLunas', ''); }
      const pay = ensurePaySheet_(ss);
      pay.appendRow([now_('dd/MM/yyyy HH:mm:ss'), r.id, r.nama, isDp ? 'DP' : 'Pelunasan', nominal, "'" + tglText, pemilik, bank,
        digit ? "'" + digit : '', saved.getUrl(), 'Ya', 'Ya', String(r.email || '')]);
      SpreadsheetApp.flush();
      syncVerifikasi_(ss, sh, m, row);
      if (CONFIG.ADMIN_EMAIL) {
        try { MailApp.sendEmail(CONFIG.ADMIN_EMAIL, '[CECS27] Bukti ' + (isDp ? 'DP' : 'pelunasan') + ' masuk — ' + r.id + ' ' + r.nama,
          'Nominal: ' + rupiah_(nominal) + '\nTanggal transfer: ' + tglText + '\nPengirim: ' + pemilik + ' (' + bank + ')\nBukti: ' + saved.getUrl() + '\n\nVerifikasi di MASTER_ADMIN.'); } catch (e2) {}
      }
      return { ok: true, id: r.id, tahap: tahap };
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    console.error(err);
    return fail_('Bukti gagal disimpan: ' + (err && err.message ? err.message : err) + '. Silakan coba lagi.');
  }
}

/* =====================================================================
 * Tombol kirim email (menu IHSR CECS) — pratinjau dulu, baru kirim
 * ===================================================================== */

const KIND_LABEL = { reg: 'Email Registrasi', dp: 'Email Verifikasi Mutasi DP', lunas: 'Email Konfirmasi Lunas' };
function menuEmailRegistrasi() { openEmailDialog_('reg'); }
function menuEmailMutasi() { openEmailDialog_('dp'); }
function menuEmailLunas() { openEmailDialog_('lunas'); }

function openEmailDialog_(kind) {
  const ui = SpreadsheetApp.getUi();
  const sh = SpreadsheetApp.getActiveSheet();
  if (sh.getSheetId() !== CONFIG.MASTER_SHEET_ID) { ui.alert('Buka tab MASTER_ADMIN, lalu klik satu sel di baris peserta yang akan dikirimi email.'); return; }
  const range = sh.getActiveRange();
  if (!range || range.getNumRows() !== 1) { ui.alert('Pilih satu baris peserta saja.'); return; }
  const p = prepareEmail_(kind, range.getRow());
  if (!p.ok) { ui.alert(p.error); return; }
  ui.showModalDialog(HtmlService.createHtmlOutput(dialogHtml_(kind, range.getRow(), p)).setWidth(780).setHeight(700), KIND_LABEL[kind] + ' — ' + p.id);
}

// Dipanggil tombol "Kirim Email" di dialog pratinjau.
function sendEmailFromDialog(kind, row, id) {
  const p = prepareEmail_(kind, row);
  if (!p.ok) throw new Error(p.error);
  if (p.id !== id) throw new Error('Data baris berubah. Tutup dialog lalu pilih ulang barisnya.');
  sendMail_(p.to, p.subject, p.html);
  const sh = masterSheet_(ss_());
  const m = masterMap_(sh);
  if (p.invoiceNew && m.invoice) sh.getRange(row, m.invoice).setValue(p.invoiceNew);
  sh.getRange(row, m[p.markKey]).setValue('Terkirim ' + now_('dd/MM/yyyy HH:mm') + ' · ' + p.status);
  return 'Email terkirim ke ' + p.to;
}

function prepareEmail_(kind, row) {
  const ss = ss_();
  const sh = masterSheet_(ss);
  const m = masterMap_(sh);
  if (!m.vData) return { ok: false, error: 'Kolom alur verifikasi belum ada. Jalankan menu IHSR CECS → Setup.' };
  SpreadsheetApp.flush();
  const r = readMasterRow_(sh, m, row);
  const id = String(r.id || '').trim();
  if (!id || row < CONFIG.MASTER_FIRST_ROW) return { ok: false, error: 'Baris ini belum berisi peserta (kolom ID kosong).' };
  const raw = rawById_(ss, id) || {};
  const to = String(r.email || raw.email || '').trim();
  if (!isEmail_(to)) return { ok: false, error: 'Email peserta ' + id + ' tidak ditemukan.' };
  if (!r.token) { r.token = newToken_(); sh.getRange(row, m.token).setValue(r.token); }
  const D = emailData_(r, raw, id);
  let status, subject, html, markKey, already, invoiceNew = '';
  if (kind === 'reg') {
    status = r.vData; markKey = 'eReg'; already = r.eReg;
    if (!status) return { ok: false, error: 'Isi kolom VERIFIKASI DATA DIRI untuk ' + id + ' terlebih dahulu.' };
    if (status === 'Terverifikasi') {
      if (!(D.harga > 0)) return { ok: false, error: 'Harga paket belum muncul. Periksa Kategori (valid) dan Paket (valid).' };
      if (!D.invoice) { invoiceNew = CONFIG.INVOICE_PREFIX + id.replace(CONFIG.ID_PREFIX, ''); D.invoice = invoiceNew; }
    }
    ({ subject, html } = emailRegistrasi_(D, status));
  } else if (kind === 'dp') {
    status = r.vDp; markKey = 'eDp'; already = r.eDp;
    if (r.vData !== 'Terverifikasi') return { ok: false, error: 'Data diri ' + id + ' belum Terverifikasi.' };
    if (!r.dpBukti) return { ok: false, error: 'Belum ada bukti DP dari ' + id + '.' };
    if (!status) return { ok: false, error: 'Isi kolom VERIFIKASI DP untuk ' + id + ' terlebih dahulu.' };
    if (status === 'Terverifikasi' && !(D.dpMasuk > 0)) return { ok: false, error: 'Isi "DP masuk (verifikasi)" dengan nominal yang cocok di rekening.' };
    ({ subject, html } = emailMutasi_(D, status));
  } else if (kind === 'lunas') {
    status = r.vLunas; markKey = 'eLunas'; already = r.eLunas;
    if (!r.lBukti) return { ok: false, error: 'Belum ada bukti pelunasan dari ' + id + '.' };
    if (!status) return { ok: false, error: 'Isi kolom VERIFIKASI PELUNASAN untuk ' + id + ' terlebih dahulu.' };
    if (status === 'Terverifikasi' && D.sisa > 0) return { ok: false, error: 'Sisa tagihan masih ' + rupiah_(D.sisa) + '. Isi "Pelunasan paket diterima" sesuai mutasi rekening.' };
    ({ subject, html } = emailLunas_(D, status));
  } else return { ok: false, error: 'Jenis email tidak dikenal.' };
  return { ok: true, id, to, subject, html, status, markKey, already: String(already || ''), invoiceNew, nama: D.nama };
}

function dialogHtml_(kind, row, p) {
  const warn = p.already ? '<div class="warn">Email ini <b>sudah pernah dikirim</b> (' + h_(p.already) + '). Kirim ulang hanya jika memang perlu.</div>' : '';
  const tone = p.status === 'Terverifikasi' ? 'ok' : 'bad';
  return '<!DOCTYPE html><html><head><base target="_top"><style>' +
    'body{font-family:Arial,sans-serif;margin:0;color:#0a1528}.top{padding:12px 4px 10px;font-size:14px;line-height:1.5}' +
    '.pill{display:inline-block;padding:2px 10px;border-radius:99px;font-weight:bold;font-size:12px}.ok{background:#e7f7ee;color:#0b7a4b}.bad{background:#fdecea;color:#b3261e}' +
    '.warn{background:#fff4d6;color:#5a4200;padding:10px 12px;border-radius:8px;font-size:13px;margin:0 0 10px}' +
    '.prev{border:1px solid #d3deeb;border-radius:8px;height:470px;overflow:auto;background:#eef3f9}' +
    '.bar{display:flex;gap:8px;justify-content:flex-end;padding:12px 0 0}button{font:bold 14px Arial;padding:10px 18px;border-radius:8px;cursor:pointer}' +
    '.go{background:#1E7BFF;color:#fff;border:0}.go:disabled{background:#9db8dc;cursor:progress}.no{background:#fff;border:1px solid #c9d6e6;color:#0B2E6B}#msg{font-size:13px;margin-right:auto;align-self:center}' +
    '</style></head><body>' +
    '<div class="top">Kepada: <b>' + h_(p.nama) + '</b> &lt;' + h_(p.to) + '&gt; &nbsp; <span class="pill ' + tone + '">' + h_(p.status) + '</span><br>Subjek: ' + h_(p.subject) + '</div>' +
    warn + '<div class="prev">' + p.html + '</div>' +
    '<div class="bar"><span id="msg"></span><button class="no" onclick="google.script.host.close()">Batal</button>' +
    '<button class="go" id="go">Kirim Email</button></div>' +
    '<script>document.getElementById("go").onclick=function(){var b=this;b.disabled=true;b.textContent="Mengirim…";' +
    'google.script.run.withSuccessHandler(function(t){document.getElementById("msg").textContent=t;setTimeout(function(){google.script.host.close()},1200)})' +
    '.withFailureHandler(function(e){b.disabled=false;b.textContent="Kirim Email";document.getElementById("msg").textContent="Gagal: "+e.message})' +
    '.sendEmailFromDialog(' + JSON.stringify(kind) + ',' + row + ',' + JSON.stringify(p.id) + ')};<\/script></body></html>';
}

/* =====================================================================
 * Pengingat pelunasan (otomatis 16 Feb 2027, atau manual dari menu)
 * ===================================================================== */

function reminderTargets_() {
  const sh = masterSheet_(ss_());
  const m = masterMap_(sh);
  const last = Math.max(CONFIG.MASTER_LAST_ROW, sh.getLastRow());
  const out = [];
  for (let row = CONFIG.MASTER_FIRST_ROW; row <= last; row++) {
    const r = readMasterRow_(sh, m, row);
    if (!String(r.id || '').startsWith(CONFIG.ID_PREFIX)) continue;
    if (r.vDp === 'Terverifikasi' && r.vLunas !== 'Terverifikasi' && toNum_(r.sisa) > 0 && !r.eReminder) out.push(row);
  }
  return out;
}

function kirimReminderPelunasan() {
  const ss = ss_();
  const sh = masterSheet_(ss);
  const m = masterMap_(sh);
  let sent = 0;
  reminderTargets_().forEach(row => {
    try {
      const r = readMasterRow_(sh, m, row);
      const id = String(r.id).trim();
      const raw = rawById_(ss, id) || {};
      const to = String(r.email || raw.email || '').trim();
      if (!isEmail_(to)) return;
      if (!r.token) { r.token = newToken_(); sh.getRange(row, m.token).setValue(r.token); }
      const { subject, html } = emailReminder_(emailData_(r, raw, id));
      sendMail_(to, subject, html);
      sh.getRange(row, m.eReminder).setValue('Terkirim ' + now_('dd/MM/yyyy HH:mm'));
      sent++;
    } catch (e) { console.warn('Reminder gagal baris ' + row + ': ' + e); }
  });
  console.log('Reminder pelunasan terkirim: ' + sent);
  return sent;
}

function menuReminderSekarang() {
  const ui = SpreadsheetApp.getUi();
  const n = reminderTargets_().length;
  if (!n) { ui.alert('Tidak ada peserta yang perlu diingatkan (DP terverifikasi, belum lunas, dan belum menerima reminder).'); return; }
  const ok = ui.alert('Kirim reminder pelunasan', 'Kirim email pengingat ke ' + n + ' peserta sekarang?\nPeserta yang sudah menerima reminder tidak dikirimi lagi.', ui.ButtonSet.YES_NO);
  if (ok !== ui.Button.YES) return;
  ui.alert('Reminder terkirim ke ' + kirimReminderPelunasan() + ' peserta.');
}

/* =====================================================================
 * Template email
 * ===================================================================== */

function emailData_(r, raw, id) {
  const link = t => CONFIG.SITE_URL + '/bayar?id=' + encodeURIComponent(id) + '&k=' + encodeURIComponent(r.token) + '&t=' + t;
  return {
    id, nama: String(r.nama || raw.nama || ''), kategori: kategoriLabel_(String(r.kategori || raw.kategori || ''), raw.inv_jenis),
    paket: String(r.paket || raw.paket || ''), email: String(r.email || raw.email || ''), wa: String(r.wa || raw.wa || ''),
    harga: toNum_(r.harga), dpmin: toNum_(r.dpmin), dpMasuk: toNum_(r.dpMasuk), lunasMasuk: toNum_(r.lunasMasuk),
    total: toNum_(r.total), sisa: toNum_(r.sisa), invoice: String(r.invoice || ''), statusPeserta: String(r.statPeserta || ''),
    cData: String(r.cData || ''), cDp: String(r.cDp || ''), cLunas: String(r.cLunas || ''),
    dpNominal: toNum_(r.dpNominal), lNominal: toNum_(r.lNominal), linkDp: link('dp'), linkLunas: link('pelunasan')
  };
}

function summaryRows_(D) {
  return [['No. Registrasi', D.id], ['Nama', D.nama], ['Kategori', D.kategori], ['Paket', 'Paket ' + D.paket], ['Email', D.email], ['WhatsApp', D.wa]];
}

function emailReceipt_(id, d) {
  const D = { id, nama: d.nama, kategori: kategoriLabel_(d.kategori, d.inv_jenis), paket: d.paket, email: d.email, wa: d.wa };
  return layout_({
    pre: 'Registrasi ' + id + ' sudah kami terima dan menunggu verifikasi panitia.',
    title: 'Registrasi Diterima', pill: ['Menunggu Verifikasi', 'warn'], nama: d.nama,
    intro: 'Terima kasih telah mendaftar <b>' + CONFIG.EVENT_NAME + '</b>. Data dan dokumen kamu sudah kami terima. Panitia akan memverifikasinya, lalu mengirim email berisi status verifikasi dan informasi pembayaran.',
    blocks: [card_('Ringkasan Registrasi', summaryRows_(D)), steps_(1)]
  });
}

function emailRegistrasi_(D, status) {
  if (status === 'Terverifikasi') {
    return {
      subject: 'Registrasi Terverifikasi — Informasi Pembayaran DP | ' + D.id,
      html: layout_({
        pre: 'Registrasi kamu terverifikasi. Silakan bayar DP 50% dan unggah buktinya.',
        title: 'Registrasi Terverifikasi', pill: ['Terverifikasi', 'ok'], nama: D.nama,
        intro: 'Data diri dan dokumen kamu telah diverifikasi panitia. Langkah berikutnya adalah membayar <b>DP minimal 50%</b>, lalu mengunggah bukti transfernya.',
        blocks: [
          D.cData ? note_('Catatan panitia', D.cData, 'info') : '',
          card_('Ringkasan Registrasi', summaryRows_(D)),
          card_('Informasi Pembayaran', [['No. <i>Invoice</i>', D.invoice], ['Harga paket', rupiah_(D.harga)], ['DP minimum (50%)', H('<b>' + rupiah_(D.dpmin) + '</b>')],
            ['Batas pelunasan', H(CONFIG.DEADLINE_PELUNASAN + ' (H-2 <i>briefing</i>)')]], true),
          bank_(D.id), button_('Unggah Bukti DP', D.linkDp),
          small_('Setelah bukti diunggah, panitia mencocokkan mutasi rekening lalu mengirim email verifikasi pembayaran.')
        ]
      })
    };
  }
  return {
    subject: 'Registrasi Belum Dapat Diverifikasi | ' + D.id,
    html: layout_({
      pre: 'Ada data registrasi yang perlu diperbaiki.',
      title: 'Verifikasi Registrasi Belum Berhasil', pill: ['Gagal Terverifikasi', 'bad'], nama: D.nama,
      intro: 'Terima kasih sudah mendaftar. Panitia belum dapat memverifikasi data registrasi kamu karena alasan berikut.',
      blocks: [
        note_('Catatan verifikasi', D.cData || 'Silakan hubungi panitia untuk detailnya.', 'bad'),
        small_('Balas email ini dengan data atau dokumen yang sudah diperbaiki. Panitia akan memeriksa ulang dan mengirim email baru.'),
        card_('Ringkasan Registrasi', summaryRows_(D))
      ]
    })
  };
}

function emailMutasi_(D, status) {
  if (status === 'Terverifikasi') {
    const lunas = D.sisa <= 0;
    return {
      subject: (lunas ? 'Pembayaran Terverifikasi — Lunas | ' : 'Pembayaran DP Terverifikasi | ') + D.id,
      html: layout_({
        pre: lunas ? 'Pembayaran kamu terverifikasi dan sudah lunas.' : 'DP kamu terverifikasi. Sisa tagihan ' + rupiah_(D.sisa) + '.',
        title: lunas ? 'Pembayaran Terverifikasi' : 'DP Terverifikasi', pill: [lunas ? 'Lunas' : 'DP Terverifikasi', 'ok'], nama: D.nama,
        intro: 'Panitia telah mencocokkan bukti transfer kamu dengan mutasi rekening IHSR.',
        blocks: [
          D.cDp ? note_('Catatan panitia', D.cDp, 'info') : '',
          card_('Status Pembayaran', [['Harga paket', rupiah_(D.harga)], ['DP diterima', rupiah_(D.dpMasuk)], ['Total diterima', rupiah_(D.total)],
            ['Sisa tagihan', H('<b>' + rupiah_(D.sisa) + '</b>')], ['Status kepesertaan', D.statusPeserta || '-']], true),
          card_('Ringkasan Registrasi', summaryRows_(D)),
          lunas ? '' : note_('Pelunasan', H('Pelunasan paling lambat <b>' + CONFIG.DEADLINE_PELUNASAN + '</b> (H-2 <i>briefing</i>). Pada tanggal tersebut kamu juga akan menerima email pengingat. Jika ingin melunasi lebih awal, transfer ke rekening di bawah lalu unggah buktinya melalui tombol ini.'), 'info'),
          lunas ? '' : bank_(D.id), lunas ? '' : button_('Unggah Bukti Pelunasan', D.linkLunas)
        ]
      })
    };
  }
  return {
    subject: 'Bukti DP Belum Sesuai | ' + D.id,
    html: layout_({
      pre: 'Bukti DP kamu belum dapat diverifikasi.',
      title: 'Verifikasi DP Belum Berhasil', pill: ['Gagal Terverifikasi', 'bad'], nama: D.nama,
      intro: 'Panitia belum dapat mencocokkan bukti DP kamu dengan mutasi rekening IHSR.',
      blocks: [
        note_('Catatan verifikasi', D.cDp || 'Silakan hubungi panitia untuk detailnya.', 'bad'),
        card_('Rincian', [['DP dilaporkan', rupiah_(D.dpNominal)], ['DP minimum (50%)', rupiah_(D.dpmin)], ['No. <i>Invoice</i>', D.invoice || '-']], true),
        bank_(D.id), button_('Unggah Ulang Bukti DP', D.linkDp)
      ]
    })
  };
}

function emailLunas_(D, status) {
  if (status === 'Terverifikasi') {
    return {
      subject: 'Pembayaran Lunas — Kepesertaan Terkonfirmasi | ' + D.id,
      html: layout_({
        pre: 'Pembayaran kamu lunas. Sampai jumpa di ' + CONFIG.EVENT_NAME + '.',
        title: 'Pembayaran Lunas', pill: ['Lunas', 'ok'], nama: D.nama,
        intro: 'Pelunasan kamu telah diverifikasi panitia. Kepesertaan kamu di <b>' + CONFIG.EVENT_NAME + '</b> sudah terkonfirmasi.',
        blocks: [
          D.cLunas ? note_('Catatan panitia', D.cLunas, 'info') : '',
          card_('Status Pembayaran', [['Harga paket', rupiah_(D.harga)], ['Total diterima', rupiah_(D.total)], ['Sisa tagihan', rupiah_(Math.max(0, D.sisa))],
            ['Status kepesertaan', D.statusPeserta || 'Terverifikasi resmi']], true),
          card_('Ringkasan Registrasi', summaryRows_(D)),
          small_('Informasi teknis pelaksanaan dan <i>briefing</i> akan dikirim menjelang kegiatan. Simpan email ini sebagai bukti pelunasan.')
        ]
      })
    };
  }
  return {
    subject: 'Bukti Pelunasan Belum Sesuai | ' + D.id,
    html: layout_({
      pre: 'Bukti pelunasan kamu belum dapat diverifikasi.',
      title: 'Verifikasi Pelunasan Belum Berhasil', pill: ['Gagal Terverifikasi', 'bad'], nama: D.nama,
      intro: 'Panitia belum dapat mencocokkan bukti pelunasan kamu dengan mutasi rekening IHSR.',
      blocks: [
        note_('Catatan verifikasi', D.cLunas || 'Silakan hubungi panitia untuk detailnya.', 'bad'),
        card_('Rincian', [['Pelunasan dilaporkan', rupiah_(D.lNominal)], ['Sisa tagihan', H('<b>' + rupiah_(D.sisa) + '</b>')], ['Batas pelunasan', CONFIG.DEADLINE_PELUNASAN]], true),
        bank_(D.id), button_('Unggah Ulang Bukti Pelunasan', D.linkLunas)
      ]
    })
  };
}

function emailReminder_(D) {
  return {
    subject: 'Pengingat Pelunasan — Batas Hari Ini ' + CONFIG.DEADLINE_PELUNASAN + ' | ' + D.id,
    html: layout_({
      pre: 'Hari ini batas pelunasan. Sisa tagihan ' + rupiah_(D.sisa) + '.',
      title: 'Pengingat Pelunasan', pill: ['Batas Hari Ini', 'warn'], nama: D.nama,
      intro: 'Hari ini, <b>' + CONFIG.DEADLINE_PELUNASAN + '</b>, adalah batas pelunasan (H-2 <i>briefing</i>). Silakan selesaikan sisa pembayaran agar kepesertaan kamu tetap aktif.',
      blocks: [
        card_('Tagihan', [['Harga paket', rupiah_(D.harga)], ['Total diterima', rupiah_(D.total)], ['Nominal yang perlu dilunasi', H('<b>' + rupiah_(D.sisa) + '</b>')]], true),
        card_('Ringkasan Registrasi', summaryRows_(D)),
        bank_(D.id), button_('Unggah Bukti Pelunasan', D.linkLunas),
        note_('Sudah membayar?', 'Abaikan email ini jika kamu sudah melakukan pelunasan dan mengunggah buktinya.', 'info')
      ]
    })
  };
}

/* ---- Komponen email (tabel + inline style agar aman di Gmail/Outlook) ---- */

function layout_(o) {
  const tones = { ok: ['#e7f7ee', '#0b7a4b'], bad: ['#fdecea', '#b3261e'], warn: ['#fff4d6', '#8a5a00'], info: ['#e7f2ff', '#1661b7'] };
  const t = tones[o.pill[1]] || tones.info;
  return '<div style="display:none;max-height:0;overflow:hidden;opacity:0">' + h_(o.pre) + '</div>' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef3f9;padding:28px 12px;font-family:Arial,Helvetica,sans-serif;color:#0a1528"><tr><td align="center">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:16px;border:1px solid #dbe5ef;overflow:hidden">' +
    '<tr><td style="height:6px;background:#0B2E6B;background-image:linear-gradient(90deg,#061a38,#0B2E6B 45%,#1E7BFF);font-size:0;line-height:0">&nbsp;</td></tr>' +
    '<tr><td align="center" style="padding:28px 32px 6px"><img src="' + CONFIG.LOGO_URL + '" width="112" alt="IN HOUSE SPORTS RESEARCH" style="display:block;width:112px;height:auto;border:0"></td></tr>' +
    '<tr><td align="center" style="padding:10px 32px 0">' +
    '<div style="font-size:11px;letter-spacing:2px;font-weight:bold;color:#1E7BFF;text-transform:uppercase">World Athletics CECS Level I · Yogyakarta 2027</div>' +
    '<h1 style="margin:10px 0 14px;font-size:25px;line-height:1.25;color:#0B2E6B">' + o.title + '</h1>' +
    '<span style="display:inline-block;background:' + t[0] + ';color:' + t[1] + ';font-weight:bold;font-size:13px;padding:6px 14px;border-radius:99px">' + h_(o.pill[0]) + '</span>' +
    '</td></tr>' +
    '<tr><td style="padding:22px 32px 4px;font-size:15px;line-height:1.65">Halo <b>' + h_(o.nama) + '</b>,<br>' + o.intro + '</td></tr>' +
    o.blocks.filter(Boolean).map(b => '<tr><td style="padding:12px 32px 0">' + b + '</td></tr>').join('') +
    '<tr><td style="padding:26px 32px 28px"><div style="border-top:1px solid #e5ebf4;padding-top:18px;font-size:12px;line-height:1.6;color:#5c6c82;text-align:center">' +
    '<b style="color:#0B2E6B;letter-spacing:1px">IN HOUSE SPORTS RESEARCH</b><br>' + CONFIG.EVENT_NAME + ' · ' + CONFIG.EVENT_DATE + '<br>' +
    'Email ini dikirim otomatis oleh sistem registrasi IHSR. Balas email ini jika ada pertanyaan.</div></td></tr>' +
    '</table></td></tr></table>';
}

function card_(title, rows, money) {
  return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #dbe5ef;border-radius:12px;border-collapse:separate;overflow:hidden">' +
    '<tr><td colspan="2" style="background:#f3f7fc;padding:10px 16px;font-size:13px;font-weight:bold;color:#0B2E6B">' + title + '</td></tr>' +
    rows.map(([k, v]) => '<tr><td style="padding:8px 16px;font-size:13px;color:#5c6c82;border-top:1px solid #edf2f8;width:44%;vertical-align:top">' + k + '</td>' +
      '<td style="padding:8px 16px;font-size:14px;color:#0a1528;border-top:1px solid #edf2f8;' + (money ? 'text-align:right;white-space:nowrap;' : '') + 'vertical-align:top">' +
      html_(v) + '</td></tr>').join('') + '</table>';
}

function bank_(id) {
  const b = CONFIG.BANK;
  return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0B2E6B;background-image:linear-gradient(120deg,#061a38,#0B2E6B 55%,#1E7BFF);border-radius:12px;color:#ffffff">' +
    '<tr><td style="padding:16px 18px;font-size:12px;color:#a9c7ea">Transfer ke rekening resmi IHSR</td></tr>' +
    '<tr><td style="padding:0 18px;font-size:13px;color:#cfe5ff;font-weight:bold">' + h_(b.nama) + '</td></tr>' +
    '<tr><td style="padding:2px 18px 0;font-size:26px;font-weight:bold;letter-spacing:1px;color:#ffffff">' + h_(b.norek) + '</td></tr>' +
    '<tr><td style="padding:2px 18px 14px;font-size:14px;color:#ffffff">a.n. ' + h_(b.atasNama) + '</td></tr>' +
    '<tr><td style="padding:10px 18px 14px;font-size:12px;color:#cfe5ff;border-top:1px solid rgba(255,255,255,.18)">Tulis <b style="color:#fff">' + h_(id) + '</b> di berita transfer agar mudah dicocokkan.</td></tr></table>';
}

function button_(label, url) {
  return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:6px 0 2px">' +
    '<a href="' + h_(url) + '" style="display:inline-block;background:#1E7BFF;color:#ffffff;text-decoration:none;font-weight:bold;font-size:15px;padding:14px 28px;border-radius:10px">' + label + '</a>' +
    '<div style="font-size:11px;color:#8494a8;margin-top:8px">Tombol tidak berfungsi? Salin tautan ini: <span style="word-break:break-all">' + h_(url) + '</span></div></td></tr></table>';
}

function note_(title, text, tone) {
  const c = { bad: ['#fdecea', '#8a1c13', '#f3c3bd'], info: ['#eef5ff', '#163a66', '#cfe0f7'] }[tone] || ['#eef5ff', '#163a66', '#cfe0f7'];
  return '<div style="background:' + c[0] + ';border:1px solid ' + c[2] + ';border-radius:12px;padding:14px 16px;font-size:14px;line-height:1.6;color:' + c[1] + '">' +
    '<b>' + title + '</b><br>' + (text && text.html ? text.html : h_(text).replace(/\n/g, '<br>')) + '</div>';
}

// Nilai dari peserta/admin selalu di-escape; markup hanya lewat {html: '...'} dari template sendiri.
function H(s) { return { html: s }; }
function html_(v) { return v && v.html ? v.html : h_(v === '' || v == null ? '-' : v); }
function small_(text) { return '<div style="font-size:13px;line-height:1.6;color:#5c6c82">' + text + '</div>'; }

function steps_(doneUpTo) {
  const s = ['Formulir terkirim', 'Verifikasi KTM, kampus, dan undangan oleh panitia', 'Terima informasi biaya dan <i>invoice</i>',
    'Bayar DP 50% dan konfirmasi pembayaran', 'Pelunasan paling lambat H-2 <i>briefing</i> (' + CONFIG.DEADLINE_PELUNASAN + ')'];
  return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #dbe5ef;border-radius:12px;border-collapse:separate">' +
    '<tr><td colspan="2" style="background:#f3f7fc;padding:10px 16px;font-size:13px;font-weight:bold;color:#0B2E6B">Alur Registrasi</td></tr>' +
    s.map((t, i) => '<tr><td style="padding:9px 0 9px 16px;width:34px;border-top:1px solid #edf2f8"><div style="width:28px;height:28px;line-height:28px;text-align:center;border-radius:50%;font-size:11px;font-weight:bold;' +
      (i < doneUpTo ? 'background:#1E7BFF;color:#fff' : 'background:#e7f2ff;color:#1661b7') + '">0' + (i + 1) + '</div></td>' +
      '<td style="padding:9px 16px 9px 10px;font-size:14px;border-top:1px solid #edf2f8;' + (i < doneUpTo ? 'font-weight:bold' : '') + '">' + t + '</td></tr>').join('') + '</table>';
}

/* =====================================================================
 * Sheet helpers
 * ===================================================================== */

function ss_() { return SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID); }
function sheetById_(ss, id, name) { return ss.getSheets().find(s => s.getSheetId() === id) || ss.getSheetByName(name); }
function masterSheet_(ss) { return sheetById_(ss, CONFIG.MASTER_SHEET_ID, CONFIG.MASTER_SHEET); }

function getSheet_() {
  const ss = ss_();
  let sheet = sheetById_(ss, CONFIG.SHEET_ID, CONFIG.SHEET_NAME);
  if (!sheet) sheet = ss.insertSheet(CONFIG.SHEET_NAME);
  if (sheet.getName() !== CONFIG.SHEET_NAME && !ss.getSheetByName(CONFIG.SHEET_NAME)) sheet.setName(CONFIG.SHEET_NAME);
  if (sheet.getLastRow() <= 1) {
    const headers = COLUMNS.map(c => c[1]);
    if (sheet.getMaxColumns() < headers.length) sheet.insertColumnsAfter(sheet.getMaxColumns(), headers.length - sheet.getMaxColumns());
    sheet.getRange(1, 1, 1, sheet.getMaxColumns()).clearContent();
    sheet.getRange(1, 1, 1, headers.length).setValues([headers])
      .setFontWeight('bold').setBackground('#0B2E6B').setFontColor('#ffffff').setWrap(true).setVerticalAlignment('middle');
    sheet.setFrozenRows(1); sheet.setFrozenColumns(3); sheet.setRowHeight(1, 60); sheet.setColumnWidths(1, headers.length, 180);
  }
  return sheet;
}

function masterMap_(sh) {
  const width = Math.max(sh.getLastColumn(), 1);
  const head = sh.getRange(1, 1, 1, width).getValues()[0].map(v => String(v).trim());
  const m = { _width: width };
  Object.keys(MASTER_BASE).forEach(k => { const i = head.indexOf(MASTER_BASE[k]); if (i >= 0) m[k] = i + 1; });
  MASTER_EXTRA.forEach(([k, label]) => { const i = head.indexOf(label); if (i >= 0) m[k] = i + 1; });
  return m;
}

function readMasterRow_(sh, m, row) {
  const vals = sh.getRange(row, 1, 1, m._width).getValues()[0];
  const o = { _row: row };
  Object.keys(m).forEach(k => { if (k[0] !== '_') o[k] = typeof vals[m[k] - 1] === 'string' ? vals[m[k] - 1].trim() : vals[m[k] - 1]; });
  return o;
}

function findMasterRow_(sh, m, id) {
  const last = Math.max(CONFIG.MASTER_LAST_ROW, sh.getLastRow());
  const ids = sh.getRange(CONFIG.MASTER_FIRST_ROW, m.id || 1, last - CONFIG.MASTER_FIRST_ROW + 1, 1).getValues();
  const i = ids.findIndex(x => String(x[0]).trim() === id);
  return i < 0 ? 0 : CONFIG.MASTER_FIRST_ROW + i;
}

function ensureMasterColumns_(sh) {
  let m = masterMap_(sh);
  const missing = MASTER_EXTRA.filter(([k]) => !m[k]);
  if (missing.length) {
    let next = m._width + 1;
    const need = next + missing.length - 1;
    if (sh.getMaxColumns() < need) sh.insertColumnsAfter(sh.getMaxColumns(), need - sh.getMaxColumns());
    missing.forEach(([k, label, g]) => {
      const c = next++;
      sh.getRange(1, c).setValue(label).setFontWeight('bold').setWrap(true).setVerticalAlignment('middle')
        .setBackground(GROUP_COLOR[g]).setFontColor('#0a1528');
      sh.setColumnWidth(c, /^c/.test(k) ? 240 : k === 'token' ? 110 : 170);
    });
    m = masterMap_(sh);
  }
  const n = CONFIG.MASTER_LAST_ROW - CONFIG.MASTER_FIRST_ROW + 1;
  const rule = SpreadsheetApp.newDataValidation().requireValueInList(VERIF, true).setAllowInvalid(false).build();
  const verifCols = ['vData', 'vDp', 'vLunas'].map(k => m[k]);
  verifCols.forEach(c => sh.getRange(CONFIG.MASTER_FIRST_ROW, c, n, 1).setDataValidation(rule));
  // Warna status: hijau = Terverifikasi, merah = Gagal Terverifikasi (aturan lama dari setup sebelumnya diganti).
  const rules = sh.getConditionalFormatRules().filter(r => !r.getRanges().some(rg => verifCols.indexOf(rg.getColumn()) >= 0 && rg.getNumColumns() === 1));
  verifCols.forEach(c => {
    const rg = sh.getRange(CONFIG.MASTER_FIRST_ROW, c, n, 1);
    rules.push(SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('Terverifikasi').setBackground('#d9f2e3').setFontColor('#0b7a4b').setRanges([rg]).build());
    rules.push(SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('Gagal Terverifikasi').setBackground('#fbe0dd').setFontColor('#b3261e').setRanges([rg]).build());
  });
  sh.setConditionalFormatRules(rules);
  if (m.token) sh.hideColumns(m.token);
  return m;
}

function backfillMaster_(ss, sh, m) {
  let filled = 0;
  const last = Math.max(CONFIG.MASTER_LAST_ROW, sh.getLastRow());
  for (let row = CONFIG.MASTER_FIRST_ROW; row <= last; row++) {
    const r = readMasterRow_(sh, m, row);
    const id = String(r.id || '').trim();
    if (!id.startsWith(CONFIG.ID_PREFIX)) continue;
    const raw = rawById_(ss, id) || {};
    let changed = false;
    if (!r.email && raw.email) { sh.getRange(row, m.email).setValue(raw.email); changed = true; }
    if (!r.wa && raw.wa) { sh.getRange(row, m.wa).setValue(asText_(raw.wa)); changed = true; }
    if (!r.folder && raw._folder) { sh.getRange(row, m.folder).setValue(raw._folder); changed = true; }
    if (!r.token) { sh.getRange(row, m.token).setValue(newToken_()); changed = true; }
    if (changed) filled++;
  }
  return filled;
}

function ensurePaySheet_(ss) {
  let sh = ss.getSheetByName(CONFIG.PAY_SHEET);
  if (!sh) {
    sh = ss.insertSheet(CONFIG.PAY_SHEET);
    sh.getRange(1, 1, 1, PAY_COLUMNS.length).setValues([PAY_COLUMNS]).setFontWeight('bold').setBackground('#0B2E6B').setFontColor('#ffffff').setWrap(true);
    sh.setFrozenRows(1); sh.setColumnWidths(1, PAY_COLUMNS.length, 160);
  }
  return sh;
}

function rawById_(ss, id) {
  const sh = sheetById_(ss, CONFIG.SHEET_ID, CONFIG.SHEET_NAME);
  if (!sh || sh.getLastRow() < 2) return null;
  const vals = sh.getRange(2, 1, sh.getLastRow() - 1, COLUMNS.length).getValues();
  const row = vals.find(r => String(r[0]).trim() === id);
  if (!row) return null;
  const o = {}; COLUMNS.forEach(([k], i) => o[k] = row[i]);
  return o;
}

/* =====================================================================
 * Helper umum
 * ===================================================================== */

function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function fail_(msg) { return { ok: false, error: msg }; }
function clean_(v) { return v == null ? '' : String(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, 2000); }
function isEmail_(s) { return /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(String(s || '')); }
function okMime_(m) { return ['image/jpeg', 'image/png', 'application/pdf'].indexOf(m) >= 0; }
function ext_(m) { return m === 'application/pdf' ? '.pdf' : (m === 'image/png' ? '.png' : '.jpg'); }
function newToken_() { return Utilities.getUuid().replace(/-/g, '').slice(0, 20); }
function now_(fmt) { return Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'Asia/Jakarta', fmt); }
function h_(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function toNum_(v) { if (typeof v === 'number') return v; const n = parseInt(String(v || '').replace(/[^\d-]/g, ''), 10); return isNaN(n) ? 0 : n; }
function rupiah_(n) { return 'Rp ' + String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
function safeName_(s) { return String(s || '').replace(/[\\/:*?"<>|#%\u0000-\u001F]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Peserta'; }
function kategoriLabel_(kategori, invJenis) {
  if (invJenis) return 'Invitasi — ' + invJenis;
  return kategori === 'Peserta Umum' ? 'Umum' : kategori;
}
function uniqueName_(folder, base, ext) {
  let name = base + ext, n = 2;
  while (folder.getFilesByName(name).hasNext()) name = base + ' (' + (n++) + ')' + ext;
  return name;
}
function sendMail_(to, subject, html) {
  const doc = '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head><body style="margin:0;padding:0;background:#eef3f9">' + html + '</body></html>';
  const opt = { to: to, subject: subject, htmlBody: doc, name: CONFIG.SENDER_NAME };
  if (CONFIG.REPLY_TO) opt.replyTo = CONFIG.REPLY_TO;
  MailApp.sendEmail(opt);
}
// Simpan sebagai teks: mencegah nol di depan hilang dan mencegah formula injection.
function asText_(v) {
  const s = v == null ? '' : String(v);
  if (!s) return '';
  if (/^[=+\-@]/.test(s) || /^\d/.test(s)) return "'" + s;
  return s;
}
