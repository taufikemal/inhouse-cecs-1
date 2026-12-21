# IHSR — Registrasi World Athletics CECS Level I Yogyakarta 2027

Form registrasi peserta untuk IN HOUSE SPORTS RESEARCH. Halaman statis di Vercel (`index.html`), data dikirim ke Google Apps Script yang menulis ke master sheet dan menyimpan dokumen ke Google Drive.

```
index.html            → halaman form (Vercel, https://inhouse-cecs-1.vercel.app)
bayar.html            → halaman Pembayaran: peserta memilih DP 50% atau Lunas lalu mengunggah bukti (/bayar?id=…&k=…[&t=dp|pelunasan], link dari email; /bayar?demo=1 untuk pratinjau)
assets/               → logo IHSR untuk header web dan email
apps-script/Code.gs   → backend Apps Script (doPost + doGet)
apps-script/Index.html→ salinan form untuk dibuka langsung dari Apps Script (opsional)
vercel.json           → header keamanan dasar
```

## Alur data

1. Peserta mengisi form di Vercel.
2. Form mengirim `POST` (JSON, `text/plain`) ke URL Web App Apps Script.
3. `Code.gs` memvalidasi isian, membuat subfolder `CECS27-0001 — Nama` di folder Drive dokumen peserta, lalu:
   - menambah satu baris data lengkap di tab **REGISTRASI_WEB** (sebelumnya *Sheet2*, gid `1331300996`), dan
   - mengisi baris kosong pertama di **MASTER_ADMIN** kolom A–D (ID, nama, kategori, paket) + catatan sumber di kolom P. Rumus harga, DP, sisa tagihan, dan status di MASTER_ADMIN langsung menghitung; kolom verifikasi tetap diisi admin.
4. Peserta menerima nomor registrasi di layar dan lewat email.

## Pemasangan backend

1. Login sebagai akun pemilik folder Drive, buka master sheet → **Ekstensi → Apps Script**.
2. Tempel `apps-script/Code.gs` ke `Code.gs`. (Opsional) tambah file HTML bernama `Index` berisi `apps-script/Index.html`.
3. Jalankan fungsi `setup` sekali dan izinkan akses Sheets, Drive, dan Gmail.
4. **Terapkan → Deployment baru → Aplikasi web** — *Jalankan sebagai: Saya*, *Yang memiliki akses: Siapa saja*. Salin URL `…/exec`.

## Menghubungkan form

Isi URL `…/exec` di `index.html`:

```html
<meta name="ihsr-api" content="https://script.google.com/macros/s/XXXX/exec">
```

Commit dan push ke `main`; Vercel men-deploy otomatis. Selama `content` kosong, form berjalan dalam **mode pratinjau** dan tidak mengirim data.

Setiap kali `Code.gs` diubah: **Terapkan → Kelola deployment → Edit → Versi baru** agar URL yang sama memakai kode terbaru.

## Pengaturan (`CONFIG` di Code.gs)

| Kunci | Fungsi |
|---|---|
| `OPEN` | `false` untuk menutup pendaftaran |
| `SEND_CONFIRMATION` | email konfirmasi ke peserta |
| `ADMIN_EMAIL` | notifikasi ke admin tiap registrasi baru |
| `BLOCK_DUPLICATE_EMAIL` | tolak email yang sudah terdaftar |

Kategori di form: Mahasiswa Aktif FIKK UNY, Alumni FIKK UNY, Invitasi (Mahasiswa/Umum), dan Umum. Di sheet, Invitasi–Mahasiswa dicatat sebagai `Mahasiswa Invitasi (Kampus Lain)`, sedangkan Invitasi–Umum dan Umum sebagai `Peserta Umum`, mengikuti TARIF_INTERNAL. Kolom `JENIS INVITASI` membedakannya (kosong = Umum tanpa undangan). Peserta invitasi wajib mengunggah dokumen undangan.

Rumus MASTER_ADMIN dan DASHBOARD memakai pemisah `;` karena locale spreadsheet `id_ID`.

Tarif tidak ditampilkan di form; tarif tetap dikelola di tab `TARIF_INTERNAL`. Kolom `KUNCI TARIF (Kategori|Paket)` di REGISTRASI_WEB memakai format yang sama dengan kunci di tab tersebut.


## Pengirim email: info@inhouse.id

Semua email ke peserta dan admin dikirim dari `CONFIG.SENDER_EMAIL` (`info@inhouse.id`, *mailbox* Hostinger).
Apps Script mengirim lewat Gmail pemilik skrip dengan alias "Kirim email sebagai", dan Gmail meneruskannya
lewat SMTP Hostinger. Dengan begitu SPF/DKIM yang dipakai adalah milik domain inhouse.id.

1. Di Gmail akun pemilik skrip: ⚙ Lihat semua setelan → **Akun dan Impor** → **Kirim email sebagai** → Tambahkan alamat email lain.
   Nama `In House Sports Research`, email `info@inhouse.id`, hapus centang "Perlakukan sebagai alias".
2. SMTP: `smtp.hostinger.com`, port `465`, SSL. Nama pengguna `info@inhouse.id`, sandi = sandi *mailbox* Hostinger.
3. Buka Webmail Hostinger info@inhouse.id, klik tautan konfirmasi dari Gmail.
4. Di spreadsheet: menu **IHSR CECS → Cek pengirim email** (izinkan akses Gmail saat diminta), kirim email uji.
5. hPanel Hostinger → Email → inhouse.id: pastikan **DKIM** aktif (SPF dan DMARC sudah terpasang).

Selama alias belum terdaftar, email **tidak** dikirim (admin mendapat pesan galat) dan kolom status tidak ditandai,
jadi bisa dikirim ulang setelah alias siap. Kosongkan `SENDER_EMAIL` untuk kembali mengirim dari Gmail pemilik skrip.

## Alur verifikasi admin (MASTER_ADMIN)

`setup()` menambahkan kolom berwarna di kanan MASTER_ADMIN (abu = kontak, biru = registrasi, kuning = DP, hijau = pelunasan) dan menu **IHSR CECS** di spreadsheet.

| Tahap | Admin mengisi | Lalu | Peserta menerima |
|---|---|---|---|
| 02 Verifikasi data | `VERIFIKASI DATA DIRI` (Terverifikasi / Gagal Terverifikasi) + `Catatan Verifikasi` | Menu ① Kirim Email Registrasi | Status, ringkasan, *invoice*, rekening BRI, tombol **Pembayaran** (peserta memilih DP 50% atau Lunas) — atau catatan perbaikan + tombol **Edit Data** (peserta memperbaiki data di halaman ringkasan; nomor registrasi tetap, status kembali Menunggu verifikasi) |
| 04 Verifikasi DP | `VERIFIKASI DP` + `Catatan Verifikasi DP` (kolom G terisi otomatis dari nominal dilaporkan; koreksi bila beda) | Menu ② Kirim Email Verifikasi Mutasi DP | Status pembayaran, status kepesertaan, tombol **Unggah Bukti Pelunasan** (batas 16 Feb 2027) |
| 05 Pengingat | — (otomatis 16 Feb 2027 08.00 WIB) | — | Sisa tagihan, rekening, tombol unggah; "abaikan jika sudah bayar" |
| 05 Verifikasi pelunasan / bayar lunas | `VERIFIKASI PELUNASAN` + catatan (kolom H terisi otomatis). Peserta yang langsung **Lunas** tanpa DP juga diverifikasi di sini (kolom DP dibiarkan kosong) | Menu ③ Kirim Email Konfirmasi Lunas | Konfirmasi lunas + **Kode Peserta** (otomatis, mis. `CECS27-P001`, tersimpan di kolom KODE PESERTA) |

Setiap menu kirim membuka **pratinjau email** dulu; email hanya terkirim setelah tombol *Kirim Email* ditekan. Waktu kirim tercatat di kolom `Email …`; mengirim ulang memunculkan peringatan.

Memilih status di kolom verifikasi otomatis menyelaraskan kolom lama: K (Status kategori) dan M (Verifikasi mutasi bank), sehingga rumus Status kepesertaan tetap bekerja.

No. Registrasi (`CECS27-0001`) diberikan saat formulir terkirim. **Kode Peserta** (`CECS27-P001`, awalan di `CONFIG.KODE_PESERTA_PREFIX`) baru diberikan saat email konfirmasi lunas dikirim, berurutan dan tidak berubah bila email dikirim ulang.

Nama berkas: dokumen registrasi `Nama Peserta_Pas Foto.jpg` (subfolder `CECS27-0001 — Nama`), bukti bayar `CECS27-0001_Nama Peserta_Bukti DP.jpg` / `_Bukti Pelunasan` / `_Bukti Lunas` (bayar penuh, folder pelunasan). Semua unggahan bayar juga dicatat di tab `PEMBAYARAN_WEB`.

Email dikirim dengan versi HTML + teks biasa, logo IHSR dan BRI ditempel langsung (inline, base64 di akhir `Code.gs`) sehingga tetap tampil walau gambar eksternal diblokir, dan tanpa cuplikan isi di inbox (hanya subjek).

Link unggah memakai token per peserta (kolom tersembunyi `Token link`). Mengganti token membuat link lama tidak berlaku.
