# Dokumentasi TireqX

**TireqX** adalah aplikasi desktop API client modern, ringan, dan *local-first* yang dibangun dengan **SvelteKit 2 + Svelte 5 + Tailwind CSS v4 + Tauri v2 + Rust** (`reqwest` & `rusqlite`).

Seluruh data workspace (Collections, Requests, Environments, dan History) disimpan secara lokal di database SQLite tanpa memerlukan akun atau sinkronisasi cloud.

---

## Daftar Isi

| Dokumen | Deskripsi |
| --- | --- |
| [Skop & Roadmap](./scope.md) | Cakupan fitur yang sudah tersedia, status modul, dan rencana pengembangan. |
| [Kompatibilitas](./compatibility.md) | Dukungan OS, runtime desktop vs browser, kompatibilitas Postman Collection v2.1 & script `pm.*`, serta protokol HTTP. |
| [Instalasi & Menjalankan](./getting-started.md) | Prasyarat, instalasi dependensi, perintah pengembangan, build, dan lokasi database lokal. |
| [Panduan Penggunaan](./usage.md) | Cara menggunakan Request Editor, Collections, Import/Export, Environments, Response Inspector, Settings, dan Shortcuts. |
| [Panduan Scripting (`tq` & `pm`)](./scripting.md) | Referensi lengkap Pre-request Script & Tests menggunakan API `tq.*` serta kompatibilitas `pm.*`. |
| [Arsitektur & Inventaris File](./architecture.md) | Struktur folder (`ui/` vs `features/`), dokumentasi lengkap setiap file, konvensi CSS, alur IPC Tauri, skema SQLite, dan standar dokumentasi kode. |

---

## Ringkasan Fitur Utama

- **HTTP Client Native (Rust `reqwest`):** Mendukung `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `HEAD`, `OPTIONS`, HTTP/2, kompresi (`gzip`, `deflate`, `brotli`), TLS via `rustls`, kontrol SSL verification, redirect policy, timeout, dan custom `User-Agent`.
- **Editor Request Lengkap:** Multi-tab, sinkronisasi dua arah URL ↔ Query Params, Headers, Body (`none`, `JSON` + Beautify & validasi, `form-data` teks/file, `x-www-form-urlencoded`, `raw`, `binary`), Authorization (`Bearer`, `Basic`, `API Key`), **Pre-request Script** & **Tests** (`tq.*` / `pm.*` dengan built-in JS IntelliSense), serta **Settings per-Request** dan ekspor cepat **Copy as cURL**.
- **Environments & Autocomplete:** Manajemen environment di halaman utama, aktivasi cepat dari dropdown/sidebar, substitusi variabel `{{variable}}`, dan autocomplete suggestion saat mengetik `{{`.
- **Collections & Import/Export:** CRUD collection dan request (popup create, inline rename, duplicate, konfirmasi hapus), pencarian cepat (`Ctrl/Cmd+K`), serta Import/Export format **Postman v2.1** dan **TireqX JSON**.
- **Response Inspector:** JSON viewer interaktif (expand/collapse object & array, syntax highlighting, line numbers, wrap, copy), tabel Headers, parser `Set-Cookie` di tab Cookies, rincian waktu (TTFB vs Download) & ukuran (Body + Headers) di tab Timeline, serta tab **Test Results**.
- **Local-First SQLite:** Seluruh data tersimpan otomatis di `tireqx.db` dengan migrasi skema otomatis.
