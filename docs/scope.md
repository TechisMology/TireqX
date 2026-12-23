# Skop Aplikasi & Roadmap

Dokumen ini menjelaskan batasan ruang lingkup (**scope**) TireqX pada versi `0.1.0`, fitur yang sudah siap pakai, serta area yang direncanakan untuk pengembangan berikutnya.

---

## 1. Tujuan & Prinsip Desain

1. **Local-First & Privat:** Semua koleksi, variabel environment, dan riwayat eksekusi disimpan di SQLite lokal (`tireqx.db`) milik pengguna.
2. **Ringan & Cepat:** Backend HTTP dan database berjalan secara native di Rust melalui Tauri v2 tanpa overhead Electron/Node runtime.
3. **Familiar namun Independen:** Menggunakan API dan format sendiri (`tq.*`, `TireqX JSON`) sambil tetap menjaga kompatibilitas praktis dengan ekosistem **Postman** (`Postman Collection v2.1` dan alias `pm.*`).

---

## 2. Dalam Skop (Sudah Tersedia)

### Workspace & Navigasi
- Sidebar rail ramping (`52px`) dengan drawer kontekstual yang dapat diubah ukurannya (`200px`–`480px`, tersimpan di `localStorage`).
- Multi-tab request dengan indikator perubahan belum tersimpan (*unsaved dot*), scroll mouse-wheel horizontal, dan tombol panah overflow pada tab bar.
- Tema **System**, **Light**, dan **Dark** yang dapat diganti dari sidebar maupun Settings.
- Notifikasi **Toast** untuk aksi ekspor, impor, simpan, dan pembersihan data.

### Request Builder
- **HTTP Methods:** `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `HEAD`, `OPTIONS`.
- **URL Bar & Params:** Validasi URL awal, auto-prefix `http://` jika scheme tidak ditulis, dan sinkronisasi dua arah antara URL bar dan tabel **Query Parameters**.
- **Headers:** Tabel key-value dengan toggle aktif/nonaktif per baris.
- **Request Body:**
  - `none`
  - `JSON` (validasi sintaks real-time + tombol **Beautify**)
  - `form-data` (field `Text` dan `File` via Base64)
  - `x-www-form-urlencoded`
  - `raw` (`text/plain`, `application/xml`, `text/html`, `application/javascript`)
  - `binary` (upload file biner dengan deteksi MIME & ukuran)
- **Authorization:** `No Auth`, `Bearer Token`, `Basic Auth`, dan `API Key` (penempatan `Header` atau `Query Params`) dengan toggle show/hide rahasia.
- **Pre-request Script:** Eksekusi JavaScript (`async/await`) dengan API `tq.*` dan kompatibilitas `pm.*`, built-in JS IntelliSense (`Ctrl+Space`), snippet bawaan, tombol **Run Script** mandiri, dan panel **Script Output**.
- **Tests (Post-response Script):** Eksekusi otomatis setelah response diterima dengan API `tq.test`, `tq.expect` (Chai-style assertions), `tq.response`, `tq.env` (ekstraksi variabel/token dari response), built-in JS IntelliSense, tombol **Run Tests**, serta tab **Test Results** pada panel Response.
- **Settings per-Request:** Override pengaturan HTTP khusus per request (`Request Timeout`, `SSL Certificate Verification`, `Follow Redirects`, `Max Redirects`, `User-Agent`, dan `Save to History`) dengan fallback *Inherit* dari global App Settings dan tombol **Reset to Defaults**.

### Collections, Environments, & History
- **Collections:** Tambah via modal popup, inline rename, duplicate request, tambah request ke collection, hapus dengan konfirmasi modal, expand/collapse all, dan pencarian cepat (`Ctrl/Cmd+K`).
- **Import & Export:** Format **Postman Collection v2.1** dan **TireqX JSON** (simpan ke folder `Downloads` atau copy JSON).
- **Environments:** Tambah via modal popup, editor variabel penuh di halaman utama, aktivasi cepat, pencarian variabel, substitusi `{{variable}}`, dan autocomplete suggestion saat mengetik `{{`.
- **History:** Pencatatan otomatis request dan response (dapat diaktifkan/nonaktifkan di Settings), buka ulang dari history ke tab baru, dan hapus riwayat.

### Response Inspector & Settings
- **Response Body:** Mode `Pretty` (JSON collapsible dengan syntax highlighting, Expand All / Collapse All) dan `Raw`, line wrap, pengaturan ukuran font, dan Copy.
- **Headers:** Tabel lengkap response headers dengan badge jumlah.
- **Cookies:** Parser otomatis header `Set-Cookie` (`Name`, `Value`, `Domain`, `Path`, `Expires/Max-Age`, `HttpOnly`, `Secure`, `SameSite`).
- **Timeline:** Visualisasi rasio **Server Wait (TTFB)** vs **Content Download**, total durasi, `Final URL`, serta rincian `Body Size` + `Headers Size`.
- **Test Results:** Ringkasan hasil assertion (`PASS`/`FAIL`), detail error per assertion, durasi eksekusi, dan output console dari tab **Tests**.
- **Settings:** Pengaturan General/Appearance, Request & HTTP (timeout, SSL verification, redirects, User-Agent, history), Shortcuts, dan Data & Storage.

---

## 3. Belum Tersedia / Roadmap Berikutnya

| Area | Status | Keterangan |
| --- | --- | --- |
| **Cookie Jar** Otomatis | Direncanakan | Menyimpan dan mengirim ulang cookie antar-request pada domain yang sama (`reqwest` cookie store). |
| **Folder Bersarang** di Collections | Direncanakan | Saat ini folder bersarang hasil import Postman diratakan menggunakan prefix `Folder / Request`. |
| **Proxy & Client Certificates** | Direncanakan | Konfigurasi HTTP/HTTPS/SOCKS proxy dan mTLS client certificate. |
| **Import cURL / OpenAPI** | Direncanakan | Konversi perintah `curl` dan spesifikasi OpenAPI/Swagger ke collection TireqX. |

---

## 4. Di Luar Skop (Out of Scope)

- Sinkronisasi cloud / akun pengguna berbayar (TireqX dirancang *local-first*).
- Load testing / stress testing berskala besar.
- Mock server bawaan.
