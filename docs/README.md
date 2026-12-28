# Dokumentasi TireqX

**TireqX** adalah aplikasi desktop API client modern, ringan, dan *local-first* yang dibangun dengan **SvelteKit 2 + Svelte 5 + Tailwind CSS v4 + Tauri v2 + Rust** (`reqwest` & `rusqlite`).

Seluruh data workspace (Collections, Nested Folders, Requests, Environments, Global Variables, Cookie Jar, dan History) disimpan secara lokal di database SQLite tanpa memerlukan akun atau sinkronisasi cloud, serta 100% dapat berjalan offline dengan font lokal terbundel.

---

## Daftar Isi

| Dokumen | Deskripsi |
| --- | --- |
| [Skop Aplikasi](./scope.md) | Cakupan fitur yang sudah tersedia dan batasan ruang lingkup proyek. |
| [Kompatibilitas](./compatibility.md) | Dukungan OS, runtime desktop vs browser, kompatibilitas Postman Collection v2.1, Postman Environment/Globals, cURL, & script `pm.*`. |
| [Instalasi & Menjalankan](./getting-started.md) | Prasyarat, instalasi dependensi, perintah pengembangan, build, dan lokasi database lokal. |
| [Panduan Penggunaan](./usage.md) | Cara menggunakan Request Editor, Import cURL, Cookie Jar, Nested Folders, Environments & Globals, Response Search, MCP Settings, dan Shortcuts. |
| [Panduan Scripting (`tq` & `pm`)](./scripting.md) | Referensi lengkap Pre-request Script & Tests menggunakan API `tq.*` serta kompatibilitas `pm.*`. |
| [Integrasi MCP Server](./mcp.md) | Panduan penggunaan `tireqx mcp`, mode Direct vs Live Bridge, daftar tool, contoh konfigurasi client, dan kebijakan redaksi keamanan. |
| [Arsitektur & Inventaris File](./architecture.md) | Struktur folder (`ui/` vs `features/`), arsitektur 3 lapis, inventaris file, konvensi CSS, alur IPC Tauri, skema SQLite, dan standar dokumentasi kode. |

---

## Ringkasan Fitur Utama

- **HTTP Client Native (Rust `reqwest`):** Mendukung `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `HEAD`, `OPTIONS`, HTTP/2, kompresi (`gzip`, `deflate`, `brotli`), TLS via `rustls`, kontrol SSL verification, redirect policy, timeout, dan custom `User-Agent`.
- **Editor Request Lengkap & Import cURL:** Multi-tab (dengan pemulihan tab & ukuran window terakhir), **Import cURL** langsung lewat paste ke URL bar atau modal Import, sinkronisasi dua arah URL ↔ Query Params, Headers, Body (`none`, `JSON` + Beautify & validasi, `form-data` teks/file, `x-www-form-urlencoded`, `raw`, `binary`), Authorization (`Bearer`, `Basic`, `API Key`), **Pre-request Script** & **Tests** (`tq.*` / `pm.*` dengan built-in JS IntelliSense), serta **Settings per-Request** dan **Copy as cURL**.
- **Cookie Jar Otomatis & Manage Cookies:** Menyimpan cookie dari `Set-Cookie` secara terenkripsi dan mengirimkannya kembali otomatis ke domain/path yang sesuai, lengkap dengan modal **Manage Cookies** per domain.
- **Collections dengan Nested Folders & Import/Export:** Folder bersarang multi-level, CRUD lengkap, pencarian cepat (`Ctrl/Cmd+K`), serta Import/Export format **TireqX JSON** dan **Postman v2.1** dengan mempertahankan hierarki folder.
- **Environments, Global Variables, & Secret Masking:** Editor variabel penuh, **Global Variables** (selalu aktif & ditimpa oleh Active Environment), penanda variabel **Secret** (tersamar default & otomatis dikosongkan saat ekspor template), autocomplete `{{variable}}`, serta Import/Export **TireqX JSON** dan **Postman Environment/Globals JSON**.
- **Response Inspector & Search (`Ctrl/Cmd+F`):** JSON viewer interaktif (fold/unfold dengan `Ctrl/Cmd+Shift+]` / `[`, syntax highlighting, line numbers, wrap, copy), **pencarian kata kunci (`Ctrl/Cmd+F`)** dengan highlight, *case-sensitive* (`Aa`), navigasi *next/prev*, dan auto-expand blok JSON, ditambah tab **Headers**, **Cookies**, **Timeline**, dan **Test Results**.
- **Local-First SQLite & Enkripsi AES-256-GCM:** Seluruh data tersimpan otomatis di `tireqx.db` (`tireqx-dev.db` saat dev) dengan enkripsi AES-256-GCM untuk Auth, Environment/Global Variables, dan Cookie Jar.
- **Built-in MCP Server (`tireqx mcp`):** Integrasi AI agent (Claude Desktop, Cursor, dll.) dengan mode Direct & Live Bridge, *append-only*, redaksi rahasia otomatis, dan pengaturan lengkap di **Settings → MCP Server**.
