/**
 * IHSR — World Athletics CECS Level I Yogyakarta 2027
 * Registrasi web → Google Sheets + Drive, verifikasi admin, email, dan pembayaran.
 *
 * Alur:
 *  01 Formulir terkirim            → REGISTRASI_WEB (data lengkap) + MASTER_ADMIN (ringkasan), dokumen ke Drive
 *  02 Verifikasi data oleh panitia → admin isi VERIFIKASI DATA DIRI + Catatan, lalu menu "① Kirim Email Registrasi"
 *  03 Informasi biaya & invoice    → ada di email registrasi (tombol Pembayaran: pilih DP 50% atau Lunas)
 *  04 Bayar DP 50% + konfirmasi    → bukti masuk folder BUKTI PEMBAYARAN + PEMBAYARAN_WEB; admin isi VERIFIKASI DP,
 *                                     lalu menu "② Kirim Email Verifikasi Mutasi DP" (tombol Unggah Bukti Pelunasan)
 *  05 Pelunasan maks. H-2 briefing → pengingat otomatis 16 Feb 2027; bukti masuk folder BUKTI PELUNASAN;
 *                                     admin isi VERIFIKASI PELUNASAN, lalu menu "③ Kirim Email Konfirmasi Lunas"
 *
 * Setelah menempel kode ini: jalankan setup() sekali, lalu Terapkan → Kelola deployment → Edit → Versi baru.
 */

const CODE_VERSION = '2026-12-21e';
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
  KODE_PESERTA_PREFIX: 'CECS27-P', // kode peserta (berbeda dari No. Registrasi), diberikan saat pembayaran lunas: CECS27-P001, P002, …
  INVOICE_PREFIX: 'INV/IHSR/CECS27/',
  SITE_URL: 'https://inhouse-cecs-1.vercel.app',
  BANK: { nama: 'Bank BRI', norek: '747601012670534', atasNama: 'Baskoro Bisma Yoga' },
  DEADLINE_PELUNASAN: '16 Februari 2027',
  REMINDER_AT: '2027-02-16T08:00:00+07:00', // waktu kirim pengingat pelunasan otomatis
  EVENT_NAME: 'World Athletics CECS Level I Yogyakarta 2027',
  EVENT_DATE: '20–23 Maret 2027 · Yogyakarta',
  OPEN: true,                 // false = tutup pendaftaran
  OPEN_PAYMENT: true,         // false = tutup unggah bukti bayar
  SEND_RECEIPT: true,         // email "Registrasi Diterima" otomatis saat formulir terkirim
  ADMIN_EMAIL: '',            // isi jika admin ingin notifikasi registrasi & bukti bayar baru
  SENDER_EMAIL: 'info@inhouse.id', // alamat pengirim semua email. Wajib terdaftar dulu di Gmail pemilik skrip:
                              // Setelan → Akun dan Impor → "Kirim email sebagai" (SMTP Hostinger). Kosongkan = kirim dari Gmail pemilik skrip.
  REPLY_TO: '',               // alamat balasan email peserta (kosong = sama dengan SENDER_EMAIL)
  SENDER_NAME: 'In House Sports Research', // nama pengirim (polos, sama dengan merek → lebih dipercaya filter spam)
  // Cuplikan inbox kosong memakai karakter tak terlihat — teknik yang juga dipakai spam, sehingga
  // menaikkan risiko masuk folder Spam. Biarkan false kecuali email sudah konsisten masuk Inbox.
  BLANK_PREVIEW: false,
  SHOW_BANK_LOGO: true,       // logo BRI di kartu rekening (desain awal). Uji 12 Des: false + EMAIL_LOGO false lebih aman dari Spam
  EMAIL_MODE: 'html',         // 'html' = desain lengkap; 'ringan' = HTML sederhana (judul tebal, tautan); 'teks' = teks biasa
  EMAIL_LOGO: true,           // logo IHSR di atas email ('html' dan 'ringan')
  TEST_EMAIL: '',             // alamat penerima untuk tesPengirimanEmail() — pakai alamat yang BUKAN akun pengirim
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
  ['eReminder', 'Reminder Pelunasan 16 Feb', 'lunas'], ['token', 'Token link (jangan diubah)', 'sys'],
  ['kode', 'KODE PESERTA (otomatis saat lunas)', 'lunas']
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
  if (p.action === 'version') return json_({ ok: true, version: CODE_VERSION });
  if (p.action === 'edit') return json_(editInfo_(p));
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle(CONFIG.PAGE_TITLE)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function doPost(e) {
  let res;
  try {
    const payload = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    res = payload.action === 'payment' ? submitPayment(payload) : payload.action === 'update' ? updateRegistration(payload) : submitRegistration(payload);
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
  SENDER_CACHE = null;
  const snd = senderState_();
  // Pengingat pelunasan otomatis
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'kirimReminderPelunasan').forEach(t => ScriptApp.deleteTrigger(t));
  const at = new Date(CONFIG.REMINDER_AT);
  let reminder = 'tidak dijadwalkan (tanggal sudah lewat)';
  if (at > new Date()) { ScriptApp.newTrigger('kirimReminderPelunasan').timeBased().at(at).create(); reminder = 'dijadwalkan ' + CONFIG.REMINDER_AT; }
  const msg = 'Setup selesai.\n• Kolom alur verifikasi di MASTER_ADMIN siap.\n• Tab ' + CONFIG.PAY_SHEET + ' siap.\n• ' + filled +
    ' baris peserta dilengkapi email/WA/token.\n• Pengingat pelunasan ' + reminder + '.\n• Pengirim email: ' + snd.from +
    (snd.mode === 'missing' ? ' — BELUM SIAP (jalankan menu Cek pengirim email)' : ' — siap') + '.\n\nMenu "IHSR CECS" muncul setelah spreadsheet dimuat ulang.';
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
    .addItem('Cek pengirim email (' + (CONFIG.SENDER_EMAIL || 'Gmail') + ')', 'cekPengirimEmail')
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
  if (m.mutasi) {
    const ok = r.vDp === 'Terverifikasi' || r.vLunas === 'Terverifikasi';
    const bad = r.vDp === 'Gagal Terverifikasi' || r.vLunas === 'Gagal Terverifikasi';
    sh.getRange(row, m.mutasi).setValue(ok ? 'Cocok di rekening' : bad ? 'Tidak cocok' : 'Belum diperiksa');
  }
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
      if (CONFIG.ADMIN_EMAIL) deliver_({ to: CONFIG.ADMIN_EMAIL, name: CONFIG.SENDER_NAME, subject: '[CECS27] Registrasi baru ' + id + ' — ' + d.nama,
        body: d.nama + '\n' + kategoriLabel_(d.kategori, d.inv_jenis) + ' | Paket ' + d.paket + '\nWA: ' + d.wa + '\n\nVerifikasi di tab MASTER_ADMIN.' });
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
    // Pilihan "Lainnya": peserta menulis nomornya sendiri di kolom "Nomor spesialisasi lain".
    if (d.spesialisasi === 'Lainnya') need('spes_lain', 'Nomor spesialisasi lain');
    else d.spes_lain = '';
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
 * Edit data oleh peserta yang Gagal Terverifikasi (tombol "Edit Data" di email)
 * Nomor registrasi tetap sama; status kembali "Menunggu verifikasi".
 * ===================================================================== */

function editContext_(id, token) {
  id = clean_(id).toUpperCase(); token = clean_(token);
  if (!id || !token) return { error: 'Link tidak lengkap. Buka tombol Edit Data dari email IHSR.' };
  const ss = ss_();
  const sh = masterSheet_(ss);
  const m = masterMap_(sh);
  const row = findMasterRow_(sh, m, id);
  if (!row) return { error: 'Nomor registrasi tidak ditemukan.' };
  const r = readMasterRow_(sh, m, row);
  if (!r.token || String(r.token) !== token) return { error: 'Link tidak valid atau sudah diganti. Gunakan tombol dari email terbaru.' };
  const raw = rawById_(ss, id);
  if (!raw) return { error: 'Data registrasi tidak ditemukan.' };
  let gate = { allowed: true, message: '' };
  if (r.vData === 'Terverifikasi') gate = { allowed: false, message: 'Data registrasi kamu sudah terverifikasi, jadi tidak perlu diperbaiki lagi. Untuk perubahan, hubungi admin IHSR.' };
  else if (r.vData !== 'Gagal Terverifikasi') gate = { allowed: false, message: 'Data kamu sedang menunggu verifikasi panitia. Halaman edit dibuka kembali bila panitia meminta perbaikan.' };
  return { ss, sh, m, row, r, raw, id, gate };
}

// Ubah baris REGISTRASI_WEB kembali ke nilai isian formulir.
function formFields_(raw) {
  const f = {};
  const txt = v => String(v == null ? '' : v).trim().replace(/^'/, ''); // nilai teks disimpan dengan awalan '
  COLUMNS.forEach(([k]) => { if (k[0] !== '_' && k.indexOf('f_') !== 0) f[k] = raw[k] instanceof Date ? raw[k] : txt(raw[k]); });
  f.kategori = f.inv_jenis ? 'Invitasi' : f.kategori === 'Peserta Umum' ? 'Umum' : f.kategori;
  const t = raw.tgl_lahir;
  if (t instanceof Date) f.tgl_lahir = Utilities.formatDate(t, Session.getScriptTimeZone() || 'Asia/Jakarta', 'yyyy-MM-dd');
  else { const x = txt(t).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); f.tgl_lahir = x ? x[3] + '-' + x[2].padStart(2, '0') + '-' + x[1].padStart(2, '0') : ''; }
  ['ok_data', 'ok_ketentuan', 'ok_privasi', 'ok_cecs', 'ok_komitmen', 'publikasi'].forEach(k => f[k] = ''); // pernyataan dicentang ulang
  return f;
}

function editInfo_(p) {
  try {
    const ctx = editContext_(p.id, p.k);
    if (ctx.error) return fail_(ctx.error);
    const { r, raw, id, gate } = ctx;
    const files = {};
    Object.keys(FILE_SLOTS).forEach(s => { if (raw['f_' + s]) files[s] = FILE_SLOTS[s].label; });
    return { ok: true, id: id, allowed: gate.allowed, message: gate.message, catatan: String(r.cData || ''),
      fields: gate.allowed ? formFields_(raw) : { nama: String(raw.nama || '') }, files: gate.allowed ? files : {} };
  } catch (err) {
    console.error(err);
    return fail_('Data registrasi tidak dapat dimuat. Coba lagi beberapa saat.');
  }
}

function updateRegistration(payload) {
  try {
    if (!payload || typeof payload !== 'object') return fail_('Data tidak terbaca.');
    const v = validate_(payload.fields || {});
    if (v.error) return fail_(v.error);
    const d = v.data;
    const files = Array.isArray(payload.files) ? payload.files : [];
    const bySlot = {};
    files.forEach(f => { if (f && FILE_SLOTS[f.slot] && f.data) bySlot[f.slot] = f; });

    const lock = LockService.getScriptLock();
    if (!lock.tryLock(30000)) return fail_('Server sedang sibuk. Tunggu sebentar lalu kirim lagi.');
    let ctx;
    try {
      ctx = editContext_(payload.id, payload.k);
      if (ctx.error) return fail_(ctx.error);
      if (!ctx.gate.allowed) return fail_(ctx.gate.message);
      const { ss, sh, m, row, r, raw, id } = ctx;
      const needed = Object.keys(FILE_SLOTS).filter(k => FILE_SLOTS[k].need(d));
      for (const slot of needed) {
        const f = bySlot[slot];
        if (f && !okMime_(f.mime)) return fail_('Format dokumen ' + FILE_SLOTS[slot].label + ' tidak didukung.');
        if (!f && !raw['f_' + slot]) return fail_('Dokumen ' + FILE_SLOTS[slot].label + ' belum diunggah.');
      }
      const rawSh = getSheet_();
      const ids = rawSh.getRange(2, 1, rawSh.getLastRow() - 1, 4).getValues();
      const ri = ids.findIndex(x => String(x[0]).trim() === id);
      if (ri < 0) return fail_('Data registrasi tidak ditemukan.');
      if (CONFIG.BLOCK_DUPLICATE_EMAIL) {
        const dup = ids.find(x => String(x[0]).trim() !== id && String(x[3]).toLowerCase() === d.email.toLowerCase() && x[2] !== 'Dibatalkan');
        if (dup) return fail_('Email ini sudah dipakai nomor registrasi ' + dup[0] + '. Gunakan email lain atau hubungi admin IHSR.');
      }
      // Dokumen pengganti disimpan di folder peserta yang sama; dokumen lama tetap ada di folder.
      let folder = null;
      const fid = (String(raw._folder || '').match(/[-\w]{25,}/) || [])[0];
      if (Object.keys(bySlot).length) {
        try { folder = fid ? DriveApp.getFolderById(fid) : null; } catch (e) { folder = null; }
        if (!folder) folder = DriveApp.getFolderById(CONFIG.FOLDER_ID).createFolder(id + ' — ' + safeName_(d.nama));
      }
      const links = {};
      needed.forEach(slot => {
        const f = bySlot[slot];
        if (!f) { links['f_' + slot] = raw['f_' + slot]; return; }
        const bytes = Utilities.base64Decode(f.data);
        if (bytes.length > CONFIG.MAX_FILE_BYTES) throw new Error('Dokumen ' + FILE_SLOTS[slot].label + ' melebihi batas ukuran.');
        const name = uniqueName_(folder, safeName_(d.nama) + '_' + FILE_SLOTS[slot].label, ext_(f.mime));
        links['f_' + slot] = folder.createFile(Utilities.newBlob(bytes, f.mime, name)).getUrl();
      });
      const stamp = now_('dd/MM/yyyy HH:mm');
      const note = 'Perbaikan data oleh peserta ' + stamp + (r.cData ? '. Catatan verifikasi sebelumnya: ' + r.cData : '');
      const values = COLUMNS.map(([key]) => {
        if (key === '_id' || key === '_ts') return raw[key];
        if (key === '_status') return 'Menunggu verifikasi';
        if (key === '_tarifkey') return d.kategori + '|' + d.paket;
        if (key === '_folder') return folder ? folder.getUrl() : raw._folder;
        if (key === '_catatan') return [String(raw._catatan || '').trim(), note].filter(Boolean).join('\n');
        if (key.indexOf('f_') === 0) return links[key] || '';
        return asText_(d[key]);
      });
      rawSh.getRange(ri + 2, 1, 1, COLUMNS.length).setValues([values]);
      const set = (k, val) => { if (m[k]) sh.getRange(row, m[k]).setValue(val); };
      set('nama', d.nama); set('kategori', d.kategori); set('paket', d.paket);
      set('email', d.email); set('wa', asText_(d.wa));
      if (folder) set('folder', folder.getUrl());
      set('vData', ''); set('cData', ''); set('eReg', '');
      set('catatan', String(r.catatan || '').replace(/ • Diperbaiki peserta .*$/, '') + ' • Diperbaiki peserta ' + stamp);
      SpreadsheetApp.flush();
      syncVerifikasi_(ss, sh, m, row);
    } finally {
      lock.releaseLock();
    }
    const id = ctx.id;
    try {
      if (CONFIG.SEND_RECEIPT) sendMail_(d.email, 'Perbaikan Data Diterima — ' + id + ' | CECS Level I 2027', emailReceipt_(id, d, true));
      if (CONFIG.ADMIN_EMAIL) deliver_({ to: CONFIG.ADMIN_EMAIL, name: CONFIG.SENDER_NAME, subject: '[CECS27] Perbaikan data ' + id + ' — ' + d.nama,
        body: d.nama + ' memperbaiki data registrasinya.\n' + kategoriLabel_(d.kategori, d.inv_jenis) + ' | Paket ' + d.paket + '\n\nVerifikasi ulang di tab MASTER_ADMIN.' });
    } catch (e3) { console.warn('Email gagal: ' + e3); }
    return { ok: true, id: id, updated: true };
  } catch (err) {
    console.error(err);
    return fail_('Perbaikan gagal disimpan: ' + (err && err.message ? err.message : err) + '. Silakan coba lagi.');
  }
}

/* =====================================================================
 * Pembayaran: info untuk halaman /bayar + unggah bukti DP / pelunasan
 * ===================================================================== */

function paymentInfo_(p) {
  try {
    const ctx = payContext_(p.id, p.k, p.t);
    if (ctx.error) return fail_(ctx.error);
    const { r, raw } = ctx;
    const P = paid_(r);
    const opsi = {
      dp: Object.assign({ nominal: toNum_(r.dpmin) }, payGate_(r, 'dp')),
      pelunasan: Object.assign({ nominal: P.sisa, setelahDp: r.vDp === 'Terverifikasi' }, payGate_(r, 'pelunasan'))
    };
    // Tahap terpilih: dari tautan email (t=dp / t=pelunasan) bila tersedia; kalau hanya satu opsi yang bisa, pilih itu.
    let tahap = ctx.tahap && opsi[ctx.tahap] && opsi[ctx.tahap].allowed ? ctx.tahap : '';
    if (!tahap && opsi.dp.allowed !== opsi.pelunasan.allowed) tahap = opsi.dp.allowed ? 'dp' : 'pelunasan';
    const g = opsi[tahap || ctx.tahap || 'dp'];
    return {
      ok: true, id: r.id, nama: r.nama, kategori: kategoriLabel_(r.kategori, raw.inv_jenis), paket: r.paket,
      invoice: String(r.invoice || ''), harga: toNum_(r.harga), dpmin: toNum_(r.dpmin), diterima: P.total, sisa: P.sisa,
      tahap: tahap, opsi: opsi, allowed: opsi.dp.allowed || opsi.pelunasan.allowed,
      message: opsi.dp.allowed || opsi.pelunasan.allowed ? '' : g.message, pending: g.pending,
      bank: CONFIG.BANK, deadline: CONFIG.DEADLINE_PELUNASAN, open: CONFIG.OPEN_PAYMENT
    };
  } catch (err) {
    return fail_('Data pembayaran tidak dapat dimuat. Coba lagi beberapa saat.');
  }
}

function payContext_(id, token, tahap) {
  id = clean_(id).toUpperCase(); token = clean_(token); tahap = clean_(tahap);
  if (!id || !token) return { error: 'Link tidak lengkap. Buka tombol Pembayaran dari email IHSR.' };
  if (tahap && tahap !== 'dp' && tahap !== 'pelunasan') return { error: 'Jenis pembayaran tidak dikenal.' };
  const ss = ss_();
  const sh = masterSheet_(ss);
  const m = masterMap_(sh);
  const row = findMasterRow_(sh, m, id);
  if (!row) return { error: 'Nomor registrasi tidak ditemukan.' };
  const r = readMasterRow_(sh, m, row);
  if (!r.token || String(r.token) !== token) return { error: 'Link tidak valid atau sudah diganti. Gunakan tombol dari email terbaru.' };
  const raw = rawById_(ss, id) || {};
  return { ss, sh, m, row, r, raw, tahap, gate: tahap ? payGate_(r, tahap) : null };
}

function payGate_(r, tahap) {
  if (r.vLunas === 'Terverifikasi') return { allowed: false, message: 'Pembayaran kamu sudah lunas dan terverifikasi. Terima kasih!' };
  if (r.vData !== 'Terverifikasi') return { allowed: false, message: 'Data registrasi kamu belum terverifikasi panitia.' };
  if (tahap === 'dp') {
    if (r.vDp === 'Terverifikasi') return { allowed: false, message: 'DP sudah terverifikasi.' };
    if (r.lBukti && !r.vLunas) return { allowed: false, message: 'Bukti pembayaran lunas kamu sedang diperiksa panitia.' };
    return { allowed: true, pending: !!r.dpBukti && !r.vDp, message: '' };
  }
  // Lunas: bayar penuh sejak awal, atau pelunasan sisa setelah DP terverifikasi.
  if (r.dpBukti && !r.vDp) return { allowed: false, message: 'Bukti DP kamu sedang diperiksa panitia. Pelunasan bisa diunggah setelah DP terverifikasi.' };
  if (paid_(r).sisa <= 0) return { allowed: false, message: 'Tidak ada sisa tagihan. Pembayaran kamu sudah memenuhi harga paket.' };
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
      if (!tahap) return fail_('Pilih jenis pembayaran: DP atau Lunas.');
      if (!gate.allowed) return fail_(gate.message);
      const penuh = tahap === 'pelunasan' && r.vDp !== 'Terverifikasi'; // langsung lunas tanpa DP
      const jenis = tahap === 'dp' ? 'DP' : penuh ? 'Lunas (bayar penuh)' : 'Pelunasan';
      const bytes = Utilities.base64Decode(file.data);
      if (bytes.length > CONFIG.MAX_FILE_BYTES) return fail_('Ukuran bukti melebihi 6 MB.');
      const isDp = tahap === 'dp';
      const folder = DriveApp.getFolderById(isDp ? CONFIG.FOLDER_DP_ID : CONFIG.FOLDER_PELUNASAN_ID);
      const base = r.id + '_' + safeName_(r.nama) + '_' + (isDp ? 'Bukti DP' : penuh ? 'Bukti Lunas' : 'Bukti Pelunasan');
      const name = uniqueName_(folder, base, ext_(file.mime));
      const saved = folder.createFile(Utilities.newBlob(bytes, file.mime, name));
      const [y, mo, d] = tgl.split('-');
      const tglText = d + '/' + mo + '/' + y;
      const set = (k, v) => { if (m[k]) sh.getRange(row, m[k]).setValue(v); };
      if (isDp) { set('dpBukti', saved.getUrl()); set('dpNominal', nominal); set('dpTgl', "'" + tglText); if (r.vDp) set('vDp', ''); }
      else { set('lBukti', saved.getUrl()); set('lNominal', nominal); set('lTgl', "'" + tglText); if (r.vLunas) set('vLunas', ''); }
      const pay = ensurePaySheet_(ss);
      pay.appendRow([now_('dd/MM/yyyy HH:mm:ss'), r.id, r.nama, jenis, nominal, "'" + tglText, pemilik, bank,
        digit ? "'" + digit : '', saved.getUrl(), 'Ya', 'Ya', String(r.email || '')]);
      SpreadsheetApp.flush();
      syncVerifikasi_(ss, sh, m, row);
      if (CONFIG.ADMIN_EMAIL) {
        try { deliver_({ to: CONFIG.ADMIN_EMAIL, name: CONFIG.SENDER_NAME, subject: '[CECS27] Bukti ' + jenis + ' masuk — ' + r.id + ' ' + r.nama,
          body: 'Nominal: ' + rupiah_(nominal) + '\nTanggal transfer: ' + tglText + '\nPengirim: ' + pemilik + ' (' + bank + ')\nBukti: ' + saved.getUrl() + '\n\nVerifikasi di MASTER_ADMIN' + (isDp ? ' (VERIFIKASI DP).' : ' (VERIFIKASI PELUNASAN), lalu kirim Email Konfirmasi Lunas.') }); } catch (e2) {}
      }
      return { ok: true, id: r.id, tahap: tahap, jenis: jenis };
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
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error('Sedang ada email lain yang diproses. Coba lagi sebentar.');
  try { return sendEmailLocked_(kind, row, id); } finally { lock.releaseLock(); }
}
function sendEmailLocked_(kind, row, id) {
  const p = prepareEmail_(kind, row);
  if (!p.ok) throw new Error(p.error);
  if (p.id !== id) throw new Error('Data baris berubah. Tutup dialog lalu pilih ulang barisnya.');
  sendMail_(p.to, p.subject, p.html);
  const sh = masterSheet_(ss_());
  const m = masterMap_(sh);
  if (p.invoiceNew && m.invoice) sh.getRange(row, m.invoice).setValue(p.invoiceNew);
  if (p.kodeNew && m.kode) sh.getRange(row, m.kode).setValue(p.kodeNew);
  sh.getRange(row, m[p.markKey]).setValue('Terkirim ' + now_('dd/MM/yyyy HH:mm') + ' · ' + p.status);
  return 'Email terkirim ke ' + p.to;
}

function prepareEmail_(kind, row) {
  const ss = ss_();
  const sh = masterSheet_(ss);
  let m = masterMap_(sh);
  if (m.vData && !m.kode) m = ensureMasterColumns_(sh); // kolom KODE PESERTA baru ditambahkan otomatis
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
  let status, subject, html, markKey, already, invoiceNew = '', kodeNew = '';
  // Kode peserta: hanya untuk peserta yang pembayarannya sudah lunas & terverifikasi (email ③, atau ② bila DP sudah menutup harga).
  const lunasNow = (kind === 'lunas' && r.vLunas === 'Terverifikasi') || (kind === 'dp' && r.vDp === 'Terverifikasi' && D.sisa <= 0);
  if (lunasNow && m.kode) { D.kode = String(r.kode || '').trim() || kodeNext_(sh, m); if (!r.kode) kodeNew = D.kode; }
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
    if (status === 'Terverifikasi' && r.vData !== 'Terverifikasi') return { ok: false, error: 'Data diri ' + id + ' belum Terverifikasi.' };
    ({ subject, html } = emailLunas_(D, status));
  } else return { ok: false, error: 'Jenis email tidak dikenal.' };
  return { ok: true, id, to, subject, html, status, markKey, already: String(already || ''), invoiceNew, kodeNew, nama: D.nama };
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
    warn + '<div class="prev">' + previewHtml_(p.html) + '</div>' +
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
    if (r.vDp === 'Terverifikasi' && r.vLunas !== 'Terverifikasi' && paid_(r).sisa > 0 && !r.eReminder) out.push(row);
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
      Utilities.sleep(1500); // jeda antar email: pengiriman beruntun mudah dianggap spam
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
  const link = t => CONFIG.SITE_URL + '/bayar?id=' + encodeURIComponent(id) + '&k=' + encodeURIComponent(r.token) + (t ? '&t=' + t : '');
  return {
    id, nama: String(r.nama || raw.nama || ''), kategori: kategoriLabel_(String(r.kategori || raw.kategori || ''), raw.inv_jenis),
    paket: String(r.paket || raw.paket || ''), email: String(r.email || raw.email || ''), wa: String(r.wa || raw.wa || ''),
    harga: toNum_(r.harga), dpmin: toNum_(r.dpmin), dpMasuk: paid_(r).dp, lunasMasuk: paid_(r).lunas,
    total: paid_(r).total, sisa: paid_(r).sisa, invoice: String(r.invoice || ''), statusPeserta: String(r.statPeserta || ''),
    cData: String(r.cData || ''), cDp: String(r.cDp || ''), cLunas: String(r.cLunas || ''),
    dpNominal: toNum_(r.dpNominal), lNominal: toNum_(r.lNominal), linkDp: link('dp'), linkLunas: link('pelunasan'), linkBayar: link(''),
    linkEdit: CONFIG.SITE_URL + '/?edit=' + encodeURIComponent(id) + '&k=' + encodeURIComponent(r.token)
  };
}

// Uang yang dihitung untuk peserta hanya yang sudah terverifikasi panitia:
// kolom G (DP masuk) dihitung setelah VERIFIKASI DP = Terverifikasi, kolom H setelah VERIFIKASI PELUNASAN = Terverifikasi.
function paid_(r) {
  const dp = r.vDp === 'Terverifikasi' ? toNum_(r.dpMasuk) : 0;
  const lunas = r.vLunas === 'Terverifikasi' ? toNum_(r.lunasMasuk) : 0;
  const total = dp + lunas;
  return { dp, lunas, total, sisa: Math.max(0, toNum_(r.harga) - total) };
}

function summaryRows_(D) {
  return [['No. Registrasi', D.id], ['Nama', D.nama], ['Kategori', D.kategori], ['Paket', 'Paket ' + D.paket], ['Email', D.email], ['WhatsApp', D.wa]];
}

function emailReceipt_(id, d, perbaikan) {
  const D = { id, nama: d.nama, kategori: kategoriLabel_(d.kategori, d.inv_jenis), paket: d.paket, email: d.email, wa: d.wa };
  return layout_({
    pre: perbaikan ? 'Perbaikan data ' + id + ' sudah kami terima dan menunggu verifikasi ulang.' : 'Registrasi ' + id + ' sudah kami terima dan menunggu verifikasi panitia.',
    title: perbaikan ? 'Perbaikan Data Diterima' : 'Registrasi Diterima', pill: ['Menunggu Verifikasi', 'warn'], nama: d.nama,
    intro: perbaikan ? 'Perbaikan data registrasi kamu sudah kami terima. Panitia akan memeriksanya kembali, lalu mengirim email berisi hasil verifikasi dan informasi pembayaran.'
      : 'Terima kasih telah mendaftar <b>' + CONFIG.EVENT_NAME + '</b>. Data dan dokumen kamu sudah kami terima. Panitia akan memverifikasinya, lalu mengirim email berisi status verifikasi dan informasi pembayaran.',
    blocks: [card_('Ringkasan Registrasi', summaryRows_(D)), steps_(1)]
  });
}

function emailRegistrasi_(D, status) {
  if (status === 'Terverifikasi') {
    return {
      subject: 'Registrasi Terverifikasi — Informasi Pembayaran | ' + D.id,
      html: layout_({
        pre: 'Registrasi kamu terverifikasi. Silakan bayar DP 50% atau langsung lunas, lalu unggah buktinya.',
        title: 'Registrasi Terverifikasi', pill: ['Terverifikasi', 'ok'], nama: D.nama,
        intro: 'Data diri dan dokumen kamu telah diverifikasi panitia. Langkah berikutnya adalah membayar <b>DP minimal 50%</b> atau <b>langsung lunas</b>, lalu mengunggah bukti transfernya. Pilih jenis pembayarannya di halaman Pembayaran.',
        blocks: [
          D.cData ? note_('Catatan panitia', D.cData, 'info') : '',
          card_('Ringkasan Registrasi', summaryRows_(D)),
          card_('Informasi Pembayaran', [['No. <i>Invoice</i>', D.invoice], ['Harga paket', rupiah_(D.harga)], ['DP minimum (50%)', H('<b>' + rupiah_(D.dpmin) + '</b>')],
            ['Batas pelunasan', H(CONFIG.DEADLINE_PELUNASAN + ' (H-2 <i>briefing</i>)')]], true),
          bank_(D.id), button_('Pembayaran', D.linkBayar),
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
        card_('Ringkasan Registrasi', summaryRows_(D)),
        button_('Edit Data', D.linkEdit),
        small_('Tombol Edit Data membuka ringkasan registrasi kamu. Perbaiki bagian yang diminta, lalu kirim ulang. Nomor registrasi tetap sama, dan panitia akan memeriksa ulang lalu mengirim email baru.')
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
          lunas && D.kode ? kode_(D.kode, D.id) : '',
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
        intro: 'Pembayaran kamu telah diverifikasi panitia dan dinyatakan lunas. Kepesertaan kamu di <b>' + CONFIG.EVENT_NAME + '</b> sudah terkonfirmasi.',
        blocks: [
          D.kode ? kode_(D.kode, D.id) : '',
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
    subject: 'Bukti Pembayaran Lunas Belum Sesuai | ' + D.id,
    html: layout_({
      pre: 'Bukti pembayaran lunas kamu belum dapat diverifikasi.',
      title: 'Verifikasi Pembayaran Lunas Belum Berhasil', pill: ['Gagal Terverifikasi', 'bad'], nama: D.nama,
      intro: 'Panitia belum dapat mencocokkan bukti pembayaran lunas kamu dengan mutasi rekening IHSR.',
      blocks: [
        note_('Catatan verifikasi', D.cLunas || 'Silakan hubungi panitia untuk detailnya.', 'bad'),
        card_('Rincian', [['Nominal dilaporkan', rupiah_(D.lNominal)], ['Sisa tagihan', H('<b>' + rupiah_(D.sisa) + '</b>')], ['Batas pelunasan', CONFIG.DEADLINE_PELUNASAN]], true),
        bank_(D.id), button_('Pembayaran', D.linkBayar)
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
  // Preheader sengaja dikosongkan: inbox hanya menampilkan subjek, tanpa cuplikan isi.
  return preheader_() +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef3f9;padding:28px 12px;font-family:Arial,Helvetica,sans-serif;color:#0a1528"><tr><td align="center">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:16px;border:1px solid #dbe5ef;overflow:hidden">' +
    '<tr><td style="height:6px;background:#0B2E6B;background-image:linear-gradient(90deg,#061a38,#0B2E6B 45%,#1E7BFF);font-size:0;line-height:0">&nbsp;</td></tr>' +
    (CONFIG.EMAIL_LOGO ? '<tr><td align="center" style="padding:28px 32px 6px"><img src="cid:ihsrlogo" width="112" height="112" alt="IN HOUSE SPORTS RESEARCH" style="display:block;width:112px;height:112px;border:0"></td></tr>' : '<tr><td style="padding-top:22px"></td></tr>') +
    '<tr><td align="center" style="padding:10px 32px 0">' +
    '<div style="font-size:11px;letter-spacing:2px;font-weight:bold;color:#1E7BFF;text-transform:uppercase">World Athletics CECS Level I · Yogyakarta 2027</div>' +
    '<h1 style="margin:10px 0 14px;font-size:25px;line-height:1.25;color:#0B2E6B">' + o.title + '</h1>' +
    '<span style="display:inline-block;background:' + t[0] + ';color:' + t[1] + ';font-weight:bold;font-size:13px;padding:6px 14px;border-radius:99px">' + h_(o.pill[0]) + '</span>' +
    '</td></tr>' +
    '<tr><td style="padding:22px 32px 4px;font-size:15px;line-height:1.65">Halo <b>' + h_(o.nama) + '</b>,<br>' + o.intro + '</td></tr>' +
    o.blocks.filter(Boolean).map(b => '<tr><td style="padding:12px 32px 0">' + b + '</td></tr>').join('') +
    '<tr><td style="padding:26px 32px 28px"><div style="border-top:1px solid #e5ebf4;padding-top:18px;font-size:12px;line-height:1.6;color:#5c6c82;text-align:center">' +
    '<b style="color:#0B2E6B;letter-spacing:1px">IN HOUSE SPORTS RESEARCH</b><br>' + CONFIG.EVENT_NAME + ' · ' + CONFIG.EVENT_DATE + '<br>' +
    'Kamu menerima email ini karena mendaftar ' + CONFIG.EVENT_NAME + '.<br>Balas email ini jika ada pertanyaan.</div></td></tr>' +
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
    '<tr><td style="padding:0 18px"><table role="presentation" cellpadding="0" cellspacing="0"><tr>' +
    (CONFIG.SHOW_BANK_LOGO ? '<td style="background:#ffffff;border-radius:8px;padding:4px;line-height:0"><img src="cid:brilogo" width="28" height="28" alt="BRI" style="display:block;width:28px;height:28px;border:0"></td>' : '') +
    '<td style="padding-left:' + (CONFIG.SHOW_BANK_LOGO ? 10 : 0) + 'px;font-size:14px;color:#ffffff;font-weight:bold">' + h_(b.nama) + '</td></tr></table></td></tr>' +
    '<tr><td style="padding:8px 18px 0;font-size:26px;font-weight:bold;letter-spacing:1px;color:#ffffff">' + h_(b.norek) + '</td></tr>' +
    '<tr><td style="padding:2px 18px 14px;font-size:14px;color:#ffffff">a.n. ' + h_(b.atasNama) + '</td></tr>' +
    '<tr><td style="padding:10px 18px 14px;font-size:12px;color:#cfe5ff;border-top:1px solid rgba(255,255,255,.18)">Tulis <b style="color:#fff">' + h_(id) + '</b> di berita transfer agar mudah dicocokkan.</td></tr></table>';
}

function button_(label, url) {
  return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:6px 0 2px">' +
    '<a href="' + h_(url) + '" style="display:inline-block;background:#1E7BFF;color:#ffffff;text-decoration:none;font-weight:bold;font-size:15px;padding:14px 28px;border-radius:10px">' + label + '</a>' +
    '</td></tr></table>';
}

function kodeNext_(sh, m) {
  const pre = CONFIG.KODE_PESERTA_PREFIX;
  const last = Math.max(CONFIG.MASTER_LAST_ROW, sh.getLastRow());
  let max = 0;
  sh.getRange(CONFIG.MASTER_FIRST_ROW, m.kode, last - CONFIG.MASTER_FIRST_ROW + 1, 1).getValues().forEach(([v]) => {
    const s = String(v).trim();
    if (s.indexOf(pre) === 0) { const n = parseInt(s.slice(pre.length), 10); if (n > max) max = n; }
  });
  return pre + String(max + 1).padStart(3, '0');
}

function kode_(kode, id) {
  return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="background:#0B2E6B;border-radius:12px;padding:18px 16px;color:#ffffff">' +
    '<div style="font-size:12px;letter-spacing:2px;color:#a9c7ea;font-weight:bold">KODE PESERTA</div>' +
    '<div style="font-size:30px;line-height:1.2;font-weight:bold;letter-spacing:1px;margin-top:4px;color:#ffffff">' + h_(kode) + '</div>' +
    '<div style="font-size:12px;color:#cfe5ff;margin-top:6px">Berbeda dengan No. Registrasi ' + h_(id) + '. Simpan kode ini sebagai identitas kepesertaan kamu.</div>' +
    '</td></tr></table>';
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
/* ---- Pengiriman email: versi HTML + teks biasa, logo ditempel (inline), tanpa preheader ---- */

// Hanya dipakai bila CONFIG.BLANK_PREVIEW = true (lihat catatan risiko spam di CONFIG).
function preheader_() {
  return CONFIG.BLANK_PREVIEW ? '<div style="display:none;max-height:0;overflow:hidden;mso-hide:all">' + new Array(90).join('&nbsp;&zwnj;') + '</div>' : '';
}

function sendMail_(to, subject, html) {
  if (CONFIG.EMAIL_MODE === 'ringan') {
    const light = lightHtml_(html);
    const r = { to: to, subject: subject, name: CONFIG.SENDER_NAME, htmlBody: light, body: htmlToText_(html), inlineImages: inlineImagesFor_(light) };
    if (CONFIG.REPLY_TO) r.replyTo = CONFIG.REPLY_TO;
    deliver_(r);
    return;
  }
  if (CONFIG.EMAIL_MODE === 'teks') {
    const t = { to: to, subject: subject, name: CONFIG.SENDER_NAME, body: htmlToText_(html) };
    if (CONFIG.REPLY_TO) t.replyTo = CONFIG.REPLY_TO;
    deliver_(t);
    return;
  }
  const doc = '<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + h_(subject) + '</title></head>' +
    '<body style="margin:0;padding:0;background:#eef3f9">' + html + '</body></html>';
  const opt = {
    to: to, subject: subject, name: CONFIG.SENDER_NAME,
    htmlBody: doc,
    body: htmlToText_(html), // versi teks biasa: email tanpa versi teks lebih mudah masuk spam
    inlineImages: inlineImagesFor_(html)
  };
  if (CONFIG.REPLY_TO) opt.replyTo = CONFIG.REPLY_TO;
  deliver_(opt);
}

/* Semua email keluar lewat sini. Dengan SENDER_EMAIL terisi, email dikirim lewat Gmail
 * memakai alias "Kirim email sebagai" → Gmail meneruskannya lewat SMTP Hostinger,
 * jadi pengirimnya benar-benar info@inhouse.id (SPF/DKIM domain inhouse.id). */
let SENDER_CACHE = null;
function senderState_() {
  if (SENDER_CACHE) return SENDER_CACHE;
  const want = String(CONFIG.SENDER_EMAIL || '').trim().toLowerCase();
  const owner = String(Session.getEffectiveUser().getEmail() || '').toLowerCase();
  if (!want) return (SENDER_CACHE = { mode: 'owner', from: owner });
  if (want === owner) return (SENDER_CACHE = { mode: 'owner', from: owner });
  const aliases = GmailApp.getAliases().map(a => String(a).toLowerCase());
  return (SENDER_CACHE = aliases.indexOf(want) >= 0
    ? { mode: 'alias', from: CONFIG.SENDER_EMAIL.trim(), owner: owner }
    : { mode: 'missing', from: CONFIG.SENDER_EMAIL.trim(), owner: owner, aliases: aliases });
}
function deliver_(o) {
  const st = senderState_();
  if (st.mode === 'missing') throw new Error('Alamat pengirim ' + st.from + ' belum terdaftar sebagai "Kirim email sebagai" di Gmail ' +
    st.owner + '. Buka menu IHSR CECS → Cek pengirim email untuk panduannya. Email TIDAK terkirim.');
  if (st.mode === 'owner') { MailApp.sendEmail(o); return; }
  const opt = { name: o.name || CONFIG.SENDER_NAME, from: st.from };
  if (o.htmlBody) opt.htmlBody = o.htmlBody;
  if (o.inlineImages && Object.keys(o.inlineImages).length) opt.inlineImages = o.inlineImages;
  if (o.replyTo) opt.replyTo = o.replyTo;
  GmailApp.sendEmail(o.to, o.subject, o.body || ' ', opt);
}

// Menu: cek apakah info@inhouse.id siap dipakai, lalu kirim 1 email uji ke akun admin.
function cekPengirimEmail() {
  const ui = SpreadsheetApp.getUi();
  SENDER_CACHE = null;
  const st = senderState_();
  if (st.mode === 'missing') {
    ui.alert('Pengirim belum siap',
      st.from + ' belum terdaftar di Gmail pemilik skrip (' + st.owner + ').\n\n' +
      'Masuk ke Gmail ' + st.owner + ' → ⚙ Lihat semua setelan → Akun dan Impor → Kirim email sebagai → Tambahkan alamat email lain:\n' +
      '• Nama: ' + CONFIG.SENDER_NAME + '\n• Email: ' + st.from + '\n• Hapus centang "Perlakukan sebagai alias"\n' +
      '• Server SMTP: smtp.hostinger.com  · Port 465 · SSL\n• Nama pengguna: ' + st.from + '  · Sandi: sandi mailbox Hostinger\n\n' +
      'Gmail mengirim kode konfirmasi ke ' + st.from + ' (buka di Webmail Hostinger). Setelah dikonfirmasi, jalankan menu ini lagi.' +
      (st.aliases.length ? '\n\nAlamat yang sudah terdaftar: ' + st.aliases.join(', ') : ''), ui.ButtonSet.OK);
    return;
  }
  const to = String(CONFIG.TEST_EMAIL || '').trim() || Session.getActiveUser().getEmail() || st.owner;
  const go = ui.alert('Pengirim siap', 'Email akan dikirim dari: ' + CONFIG.SENDER_NAME + ' <' + st.from + '>\n\nKirim 1 email uji ke ' + to + '?', ui.ButtonSet.YES_NO);
  if (go !== ui.Button.YES) return;
  deliver_({ to: to, name: CONFIG.SENDER_NAME, subject: 'Uji pengirim — In House Sports Research',
    body: 'Halo,\n\nIni email uji dari sistem registrasi CECS Level I 2027. Jika email ini masuk dari ' + st.from + ', pengaturan pengirim sudah benar.\n\nSalam,\nIn House Sports Research' });
  ui.alert('Terkirim', 'Email uji terkirim ke ' + to + '. Cek alamat pengirimnya dan pastikan masuk Inbox.', ui.ButtonSet.OK);
}

function inlineImagesFor_(html) {
  const imgs = {};
  if (html.indexOf('cid:ihsrlogo') >= 0) imgs.ihsrlogo = Utilities.newBlob(Utilities.base64Decode(ASSET_IHSR_LOGO), 'image/png', 'ihsr-logo.png');
  if (html.indexOf('cid:brilogo') >= 0) imgs.brilogo = Utilities.newBlob(Utilities.base64Decode(ASSET_BRI_LOGO), 'image/png', 'bri-logo.png');
  return imgs;
}

// Pratinjau di dialog admin: cid: tidak bisa dibuka browser, jadi pakai data URI.
function previewHtml_(html) {
  return html.replace(/cid:ihsrlogo/g, 'data:image/png;base64,' + ASSET_IHSR_LOGO)
    .replace(/cid:brilogo/g, 'data:image/png;base64,' + ASSET_BRI_LOGO);
}

function htmlToText_(html) {
  let t = html
    .replace(/<div style="display:none[^>]*>[\s\S]*?<\/div>/, '')
    .replace(/<div style="font-size:11px;color:#8494a8[^>]*>[\s\S]*?<\/div>/g, '')
    .replace(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g, (m, href, label) => '\n' + label.replace(/<[^>]+>/g, '') + ':\n' + href + '\n')
    .replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|tr|h1|table)>/gi, '\n').replace(/<\/td>/gi, '   ')
    .replace(/<img[^>]*>/gi, '').replace(/<[^>]+>/g, '');
  t = t.replace(/&nbsp;/g, ' ').replace(/&zwnj;|&#847;/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  return t.split('\n').map(l => l.replace(/[ \t]+/g, ' ').trim()).filter((l, i, a) => l || (a[i - 1] || '')).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
// Simpan sebagai teks: mencegah nol di depan hilang dan mencegah formula injection.
function asText_(v) {
  const s = v == null ? '' : String(v);
  if (!s) return '';
  if (/^[=+\-@]/.test(s) || /^\d/.test(s)) return "'" + s;
  return s;
}

/* =====================================================================
 * Uji pengiriman: jalankan tesPengirimanEmail() dari editor Apps Script.
 * Mengirim 3 email ke CONFIG.TEST_EMAIL untuk mencari pemicu folder Spam:
 *   Tes 1  teks pendek, tanpa tautan/rekening   → jika Spam: masalahnya reputasi akun pengirim
 *   Tes 2  isi email pembayaran, teks biasa     → jika Spam (Tes 1 tidak): pemicunya isi/tautan pembayaran
 *   Tes 3  isi email pembayaran, desain HTML    → jika Spam (Tes 2 tidak): pemicunya desain/gambar → EMAIL_MODE 'teks'
 * ===================================================================== */
function tesPengirimanEmail() {
  const to = String(CONFIG.TEST_EMAIL || '').trim();
  if (!isEmail_(to)) throw new Error('Isi CONFIG.TEST_EMAIL dengan alamat penerima uji (bukan akun pengirim), lalu jalankan lagi.');
  const D = {
    id: 'CECS27-0000', nama: 'Peserta Uji', kategori: 'Umum', paket: 'Mandiri', email: to, wa: '081200000000',
    harga: 4000000, dpmin: 2000000, dpMasuk: 0, lunasMasuk: 0, total: 0, sisa: 4000000, invoice: CONFIG.INVOICE_PREFIX + '0000',
    statusPeserta: 'Belum resmi', cData: '', cDp: '', cLunas: '', dpNominal: 0, lNominal: 0,
    linkDp: CONFIG.SITE_URL + '/bayar?demo=1&t=dp', linkLunas: CONFIG.SITE_URL + '/bayar?demo=1&t=pelunasan', linkBayar: CONFIG.SITE_URL + '/bayar?demo=1', linkEdit: CONFIG.SITE_URL + '/?edit=demo'
  };
  const { subject, html } = emailRegistrasi_(D, 'Terverifikasi');
  deliver_({ to: to, name: CONFIG.SENDER_NAME, subject: 'Tes 1/3 — email uji IHSR',
    body: 'Halo,\n\nIni email uji dari sistem registrasi In House Sports Research. Tidak perlu dibalas.\n\nSalam,\nIHSR' });
  Utilities.sleep(3000);
  deliver_({ to: to, name: CONFIG.SENDER_NAME, subject: 'Tes 2/3 — ' + subject, body: htmlToText_(html) });
  Utilities.sleep(3000);
  const mode = CONFIG.EMAIL_MODE; CONFIG.EMAIL_MODE = 'html';
  try { sendMail_(to, 'Tes 3/3 — ' + subject, html); } finally { CONFIG.EMAIL_MODE = mode; }
  Logger.log('3 email uji terkirim ke ' + to + '. Cek Inbox dan Spam, lalu catat mana yang masuk Spam.');
}

// HTML ringan: dibangun dari versi teks — paragraf, judul bagian tebal, tautan sebagai tombol sederhana.
const LIGHT_TITLES = ['Ringkasan Registrasi', 'Informasi Pembayaran', 'Status Pembayaran', 'Tagihan', 'Rincian', 'Pelunasan',
  'Catatan panitia', 'Catatan verifikasi', 'Alur Registrasi', 'Transfer ke rekening resmi IHSR', 'Sudah membayar?'];
function lightHtml_(html) {
  const lines = htmlToText_(html).split('\n');
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const next = lines[i + 1] || '';
    if (/:$/.test(l) && /^https?:\/\//.test(next)) {
      out.push('<p style="margin:18px 0"><a href="' + h_(next) + '" style="background:#1E7BFF;color:#ffffff;text-decoration:none;font-weight:bold;padding:11px 20px;border-radius:6px;display:inline-block">' + h_(l.slice(0, -1)) + '</a></p>');
      i++; continue;
    }
    if (!l) { out.push('<br>'); continue; }
    if (i < 2 && /World Athletics CECS/.test(l)) continue;      // eyebrow
    if (LIGHT_TITLES.indexOf(l) >= 0) { out.push('<b style="color:#0B2E6B">' + h_(l) + '</b><br>'); continue; }
    if (/^\d{9,}$/.test(l)) { out.push('<span style="font-size:20px;font-weight:bold;letter-spacing:1px">' + h_(l) + '</span><br>'); continue; }
    out.push(h_(l) + '<br>');
  }
  const head = CONFIG.EMAIL_LOGO ? '<img src="cid:ihsrlogo" width="72" height="72" alt="IN HOUSE SPORTS RESEARCH" style="display:block;width:72px;height:72px;border:0;margin:0 0 12px"><br>' : '';
  const body = out.join('').replace(/(<br>){3,}/g, '<br><br>');
  // judul (baris pertama setelah eyebrow) dibuat besar
  return '<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.6;color:#1a1a1a;max-width:560px">' + head +
    body.replace(/^([^<]+)<br>/, '<span style="font-size:20px;font-weight:bold;color:#0B2E6B">$1</span><br>') + '</div>';
}

/* Uji desain: jalankan tesDesainEmail() — 3 versi email pembayaran ke CONFIG.TEST_EMAIL.
 *   Tes A  desain lengkap TANPA gambar          → Inbox: pemicunya gambar; pakai EMAIL_LOGO false + SHOW_BANK_LOGO false
 *   Tes B  HTML ringan tanpa gambar              → Inbox: pakai EMAIL_MODE 'ringan' + EMAIL_LOGO false
 *   Tes C  HTML ringan + logo IHSR               → Inbox: pakai EMAIL_MODE 'ringan' (logo tetap tampil)
 */
function tesDesainEmail() {
  const to = String(CONFIG.TEST_EMAIL || '').trim();
  if (!isEmail_(to)) throw new Error('Isi CONFIG.TEST_EMAIL dengan alamat penerima uji, lalu jalankan lagi.');
  const D = {
    id: 'CECS27-0000', nama: 'Peserta Uji', kategori: 'Umum', paket: 'Mandiri', email: to, wa: '081200000000',
    harga: 4000000, dpmin: 2000000, invoice: CONFIG.INVOICE_PREFIX + '0000',
    linkDp: CONFIG.SITE_URL + '/bayar?demo=1&t=dp', linkLunas: CONFIG.SITE_URL + '/bayar?demo=1&t=pelunasan', linkBayar: CONFIG.SITE_URL + '/bayar?demo=1', linkEdit: CONFIG.SITE_URL + '/?edit=demo'
  };
  const save = { mode: CONFIG.EMAIL_MODE, logo: CONFIG.EMAIL_LOGO, bank: CONFIG.SHOW_BANK_LOGO };
  const run = (label, mode, logo, bank) => {
    CONFIG.EMAIL_MODE = mode; CONFIG.EMAIL_LOGO = logo; CONFIG.SHOW_BANK_LOGO = bank;
    const e = emailRegistrasi_(D, 'Terverifikasi');
    sendMail_(to, label + ' — ' + e.subject, e.html);
    Utilities.sleep(3000);
  };
  try {
    run('Tes A/3', 'html', false, false);
    run('Tes B/3', 'ringan', false, false);
    run('Tes C/3', 'ringan', true, false);
  } finally { CONFIG.EMAIL_MODE = save.mode; CONFIG.EMAIL_LOGO = save.logo; CONFIG.SHOW_BANK_LOGO = save.bank; }
  Logger.log('3 email uji desain terkirim ke ' + to + '.');
}

/* =====================================================================
 * Aset gambar email (PNG base64) — ditempel langsung ke email agar logo
 * tetap tampil walau gambar eksternal diblokir. Jangan diedit manual.
 * ===================================================================== */
const ASSET_IHSR_LOGO = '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';
const ASSET_BRI_LOGO = 'iVBORw0KGgoAAAANSUhEUgAAADgAAAA4CAMAAACfWMssAAAAYFBMVEUAUZsAAAAAVqUAUZsAP38AVakAUZsAUp0AUZwAP78AAP8Af38AS5UAUZsAUZsAUpQAAH8AZpkAU6AANJkATpcATpkAU6AAf/8AT5oAVX8AVKAAAAAAAAAAAAAAAAAAAAD5R2SMAAAAIHRSTlP9AP5pBAONz68EAQIRTjMUAgXVBStIcwJtBpEAAAAAAODYPO8AAALbSURBVHhepVfpmtsgDGQwGHPYiXPstn3/B+0HkjDeYG+21T8cj0foGCkKsEgfN/W2uY8ECyhYzDet38YprW8zLJTF8BNYNq0HWIWZ2bSYkPO5+lLOdNIzVHLloNU0FBud/DqW46ToZe3KSQ5WDYxbwBZnelWP9OAy8svljZkpB8WEC1ZjvPfGBIgTi0neWIC/PcVkPJ701Yk/MGEVRqxYhNIDiCuY84KAFeytMIf8DttKHNoh5CcxJomIhQ/EX4EwGzCGCz1PhDREqUd4GHa8CwRAN18QCzCUlOkJ5hugpYvoJddWrslyaT3B/hT4eBOI+MVVCta3rtpA+diCQ55/G5w7v+hKTGHJ01yg58FZue71WHIUpZKURTwLzl36hYIaQ6JaKUE9AW44l7N4Dat0RG7fY6Df+jMTXq9WcIXwENjgfsEixGvtwBRzrA5KrsHl6g1RekG7hCvVba/IpduU0gM8ApdebpQLVV8f2OByroOVRsx8hOsCPTdwqRGTEy+iUfm6QIOFZeoFV/l6wNw7rEojbMC142cXGKu+Fj9jrH42fD3GLfFTJtyAt4cEps9oW2QMiNVVxUJwFNUttcTJEqXUjrNXAPdaFBSeDdlcs1s5e+QukacFgK/ItnROSw7wO297yCNBbpBDbqumzMnbQyXfkCqFiPDZNtapdFQkVdC+JU/FykvmSVZ3IoB4NnQ8e0fq1MpOie3xmIuB52Hu5owMZhOez7MxJ8OKdC1L6+8qdekMaHjIOJm1EZVzOmekQVqBiLhUzpNRbl6AzQDZL29FRatxQuodyz3r6NnZHmhpBSjaWi3iQtP2C7BZVywvQepBuwNbl7NZkOKKR5E77QINVjG75+SVbIYvG1mAyKQezN23ZlLkZa2sZBxdPfOHlz8SOBb9nSXZOwclV9bTOAzj6ASm3dgx2f1cell0mz2tZ7z7Pf9ntf6HZf6Zl3n6++BeUntoN/r78BeGBxw5TNdbawAAAABJRU5ErkJggg==';
