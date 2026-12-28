# Skop Aplikasi

Dokumen ini menjelaskan batasan ruang lingkup (**scope**) TireqX, fitur yang sudah tersedia, serta hal-hal yang secara sengaja berada di luar cakupan proyek.

---

## 1. Tujuan & Prinsip Desain

1. **Local-First & Privat:** Semua koleksi, folder, variabel environment/globals, cookie, dan riwayat eksekusi disimpan di SQLite lokal (`tireqx.db`) milik pengguna dengan enkripsi AES-256-GCM untuk data sensitif.
2. **Ringan, Cepat, & 100% Offline:** Backend HTTP dan database berjalan secara native di Rust melalui Tauri v2, lengkap dengan font lokal terbundel tanpa ketergantungan cloud atau runtime Electron.
3. **Familiar namun Independen:** Menggunakan API dan format sendiri (`tq.*`, `TireqX JSON`) sambil tetap menjaga kompatibilitas praktis dengan ekosistem **Postman** (`Postman Collection v2.1`, `Postman Environment/Globals`, dan alias `pm.*`) serta **cURL**.

---

## 2. Dalam Skop (Sudah Tersedia)

### Workspace & Navigasi
- Sidebar rail ramping (`52px`) dengan drawer kontekstual yang dapat diubah ukurannya (`200px`–`480px`, tersimpan di `localStorage`).
- Multi-tab request dengan indikator perubahan belum tersimpan (*unsaved dot*), scroll mouse-wheel horizontal, tombol panah overflow, serta **pemulihan tab & ukuran/posisi window terakhir** saat aplikasi dibuka ulang.
- Tema **System**, **Light**, dan **Dark** dengan font lokal 100% offline (`Inter`, `JetBrains Mono`, `Sora`).
- Notifikasi **Toast** untuk aksi ekspor, impor, simpan, dan pembersihan data.

### Request Builder & Cookie Jar
- **HTTP Methods:** `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `HEAD`, `OPTIONS`.
- **URL Bar, Params, & Import cURL:** Validasi URL awal, auto-prefix `http://`, sinkronisasi dua arah **URL ↔ Query Parameters**, serta **Import cURL** langsung lewat paste ke URL bar maupun modal Import.
- **Headers:** Tabel key-value dengan toggle aktif/nonaktif per baris.
- **Request Body:** `none`, `JSON` (validasi sintaks real-time + **Beautify**), `form-data` (`Text` & `File` via Base64), `x-www-form-urlencoded`, `raw` (`text/plain`, `application/xml`, `text/html`, `application/javascript`), dan `binary`.
- **Authorization:** `No Auth`, `Bearer Token`, `Basic Auth`, dan `API Key` (`Header` atau `Query Params`) dengan toggle show/hide rahasia.
- **Cookie Jar Otomatis & Manage Cookies:** Penyimpanan terenkripsi otomatis dari `Set-Cookie`, pengiriman ulang otomatis ke domain/path yang cocok, serta modal **Manage Cookies** (lihat, tambah, edit, hapus per domain).
- **Pre-request Script & Tests:** Eksekusi JavaScript (`async/await`) dengan API `tq.*` dan kompatibilitas `pm.*`, built-in JS IntelliSense (`Ctrl+Space`), snippet bawaan, tombol **Run Script** / **Run Tests**, dan tab **Test Results**.
- **Settings per-Request:** Override pengaturan HTTP khusus per request (`Request Timeout`, `SSL Verification`, `Follow Redirects`, `Max Redirects`, `User-Agent`, `Save to History`) dengan fallback *Inherit* dari global App Settings.

### Collections, Environments, Globals, & History
- **Collections & Nested Folders:** Struktur folder bersarang multi-level (`parent_id`), CRUD lengkap (popup create, inline rename, duplicate, konfirmasi hapus), expand/collapse all, dan pencarian cepat (`Ctrl/Cmd+K`).
- **Import & Export Collections:** Format **TireqX JSON** (default) dan **Postman Collection v2.1** dengan mempertahankan hierarki nested folders.
- **Environments, Global Variables, & Secret Masking:** Editor variabel penuh, **Global Variables** (akses dari dropdown Environment kanan atas & header panel Environments), penanda variabel **Secret** (tersamar default dengan tombol show/hide), substitusi `{{variable}}` + autocomplete (nilai secret tersamar), serta **Import & Export Environments** (**TireqX JSON** & **Postman Environment/Globals JSON** dengan proteksi default mengosongkan nilai secret).
- **History:** Pencatatan otomatis request dan response dengan redaksi kredensial, buka ulang dari history ke tab baru, dan hapus riwayat.

### Response Inspector, MCP Server, & Settings
- **Response Body & Search (`Ctrl/Cmd+F`):** Mode `Pretty` (JSON collapsible dengan syntax highlighting, `Ctrl/Cmd+Shift+]` Expand All, `Ctrl/Cmd+Shift+[` Collapse All) dan `Raw`, **pencarian kata kunci (`Ctrl/Cmd+F`)** dengan highlight, *case-sensitive* (`Aa`), navigasi *next/prev* (`Enter`/`Shift+Enter`), auto-expand JSON terlipat, line wrap, pengaturan ukuran font, dan Copy.
- **Headers, Cookies, Timeline, & Test Results:** Tabel headers, parser `Set-Cookie`, grafik **Server Wait (TTFB)** vs **Content Download**, rincian ukuran, serta laporan hasil assertion `PASS`/`FAIL`.
- **Built-in MCP Server (`tireqx mcp`):** Mode **Live Bridge** & **Direct**, *append-only*, redaksi kredensial otomatis, serta panel konfigurasi & generator JSON di **Settings → MCP Server**.
- **Settings:** Pengaturan General/Appearance, Request & HTTP, MCP Server, Shortcuts, dan Data & Storage.

---

## 3. Di Luar Skop (Out of Scope)

- Sinkronisasi cloud / akun pengguna berbayar (TireqX dirancang *local-first*).
- Load testing / stress testing berskala besar.
- Mock server bawaan.
