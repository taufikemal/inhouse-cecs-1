# IHSR — Registrasi World Athletics CECS Level I Yogyakarta 2027

Form registrasi peserta untuk IN HOUSE SPORTS RESEARCH. Halaman statis di Vercel (`index.html`), data dikirim ke Google Apps Script yang menulis ke master sheet dan menyimpan dokumen ke Google Drive.

```
index.html            → halaman form (Vercel, https://inhouse-cecs-1.vercel.app)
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
