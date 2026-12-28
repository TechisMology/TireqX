<p align="center">
  <img src="static/tireqx.png" alt="TireqX Logo" width="140" />
</p>

<h1 align="center">TireqX</h1>

<p align="center">
  <strong>Fast, lightweight, local-first API client — a modern open-source Postman alternative.</strong>
</p>

<p align="center">
  <em>Built for speed and privacy. Keep your collections, environments, cookies, and secrets encrypted on your own machine, migrate effortlessly from Postman or cURL, and work 100% offline with zero cloud account required.</em>
</p>

<p align="center">
  <a href="https://github.com/TechisMology/TireqX/releases">
    <img src="https://img.shields.io/github/v/release/TechisMology/TireqX?include_prereleases&sort=semver&style=flat-square&color=6366F1&label=Release" alt="Latest Release" />
  </a>
  <a href="https://github.com/TechisMology/TireqX/releases">
    <img src="https://img.shields.io/github/downloads/TechisMology/TireqX/total?style=flat-square&color=16A34A&label=Downloads" alt="Total Downloads" />
  </a>
  <a href="./LICENSE">
    <img src="https://img.shields.io/badge/License-MIT-0F172A?style=flat-square" alt="MIT License" />
  </a>
  <img src="https://img.shields.io/badge/Platform-Linux%20%7C%20Arch%20%7C%20macOS%20%7C%20Windows-475569?style=flat-square" alt="Supported Platforms" />
</p>

<p align="center">
  <a href="https://github.com/TechisMology/TireqX/releases"><strong>Download Latest Release</strong></a>
  &nbsp;·&nbsp;
  <a href="./docs/README.md">Documentation</a>
  &nbsp;·&nbsp;
  <a href="./docs/mcp.md">MCP Server</a>
  &nbsp;·&nbsp;
  <a href="https://github.com/TechisMology/TireqX/issues">Report Bug</a>
</p>

---

## Download

Unduh installer sesuai sistem operasi Anda melalui halaman **[GitHub Releases](https://github.com/TechisMology/TireqX/releases)**:

| Platform | Format Paket | Cara Install Singkat |
| --- | --- | --- |
| **Linux (Debian / Ubuntu)** | `.deb` | `sudo dpkg -i TireqX_*.deb` |
| **Linux (Fedora / RHEL)** | `.rpm` | `sudo rpm -i TireqX-*.rpm` |
| **Linux (Universal)** | `.AppImage` | `chmod +x TireqX_*.AppImage && ./TireqX_*.AppImage` |
| **Arch Linux / CachyOS / EndeavourOS** | `.pkg.tar.zst` | `sudo pacman -U tireqx-*.pkg.tar.zst` |
| **macOS (Apple Silicon & Intel)** | `aarch64.dmg` / `x64.dmg` | Buka `.dmg` lalu tarik **TireqX** ke folder **Applications** |
| **Windows (x64)** | `-setup.exe` / `.msi` | Jalankan installer lalu ikuti panduan instalasi |

### Verifikasi Checksum (`SHA256SUMS.txt`)
Setiap rilis dilengkapi `SHA256SUMS.txt` untuk memastikan integritas file sebelum dipasang:
```bash
sha256sum -c SHA256SUMS.txt
```

> **Catatan Windows & macOS:** Build beta awal belum menggunakan sertifikat *code-signing*. Di Windows pilih **More info → Run anyway** pada SmartScreen; di macOS tarik TireqX ke **Applications**, buka sekali, lalu pilih **System Settings → Privacy & Security → Open Anyway** (atau jalankan `xattr -dr com.apple.quarantine /Applications/TireqX.app`).

---

## Kenapa TireqX?

- **Ringan, Cepat, & 100% Offline:** Aplikasi desktop native yang hemat memori dengan font lokal terbundel, langsung siap digunakan tanpa *bloat* atau koneksi internet.
- **100% Local-First & Privat:** Tanpa login dan tanpa cloud. Seluruh koleksi, environment, cookie, dan riwayat tersimpan lokal di perangkat Anda dengan enkripsi **AES-256-GCM** untuk kredensial Auth, variabel Environment/Globals, dan Cookie Jar, izin file ketat (`0700`/`0600`), serta redaksi rahasia otomatis di riwayat.
- **Mudah Migrasi dari Postman & cURL:** Mendukung impor & ekspor **Postman Collection v2.1** (beserta nested folders dan script `prerequest`/`test`), **Postman Environment/Globals JSON**, **Import cURL** (paste langsung ke URL bar maupun modal Import), serta kompatibilitas penuh script **`pm.*`** di samping API bawaan **`tq.*`**.
- **Siap untuk AI Workflow (Built-in MCP Server):** Hubungkan asisten AI lokal (Claude Desktop, Cursor, dll.) langsung ke workspace TireqX secara aman dengan kontrol langsung dari menu **Settings → MCP Server**.

---

## Fitur Utama

- **HTTP Client Lengkap:** Mendukung `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `HEAD`, `OPTIONS`, HTTP/2, dekompresi otomatis (`gzip`, `deflate`, `brotli`), kontrol SSL verification, redirect policy, timeout, dan custom `User-Agent`.
- **Request Builder Produktif & Import cURL:**
  - Multi-tab workspace (otomatis memulihkan tab terakhir & ukuran window) dengan sinkronisasi dua arah **URL ↔ Query Params**.
  - **Import cURL Instan:** Tempel perintah `curl` langsung ke URL bar atau lewat modal Import untuk otomatis mengisi method, URL, headers, auth, dan body.
  - **Body:** `none`, `JSON` (validasi + Beautify), `form-data` (Text & File upload), `x-www-form-urlencoded`, `raw` (Text/XML/HTML/JS), dan `binary`.
  - **Authorization:** `No Auth`, `Bearer Token`, `Basic Auth`, dan `API Key` (`Header` / `Query`).
  - **Per-Request Settings:** Override timeout, SSL, redirect, User-Agent, dan pencatatan history khusus per request.
  - **Aksi Cepat:** `Save As...`, `Copy as cURL`, `Copy Resolved URL`, `Clear Response`, dan `Reset Request`.
- **Cookie Jar Otomatis & Manage Cookies:** Menyimpan cookie dari header `Set-Cookie` secara terenkripsi dan mengirimkannya kembali otomatis ke domain/path yang sesuai, lengkap dengan modal **Manage Cookies** (lihat, tambah, edit, hapus per domain).
- **Collections dengan Nested Folders:** Mendukung struktur **folder bersarang multi-level**, CRUD lengkap, shortcut pencarian cepat `Ctrl/Cmd+K`, serta impor & ekspor **TireqX JSON** dan **Postman v2.1** dengan mempertahankan hierarki folder.
- **Environments, Global Variables, & Secret Masking:**
  - Editor variabel penuh, **Global Variables** (selalu aktif di semua request dengan override otomatis oleh Environment aktif), dan penanda variabel **Secret** (tersamar secara default dengan tombol lihat/sembunyikan).
  - Autocomplete **`{{variable}}`** di seluruh input request (nilai *Secret* otomatis tersamar).
  - **Import & Export Environments** format **TireqX JSON** dan **Postman Environment/Globals JSON**, dengan opsi keamanan otomatis mengosongkan nilai *Secret* saat ekspor template.
- **Scripting & Automated Tests:**
  - **Pre-request Script** & **Tests (Post-response)** (`tq.test`, Chai-style `tq.expect`, `tq.response`, `tq.env`, `tq.vars`, dukungan `async/await` & alias `pm.*`).
  - Dilengkapi **JS IntelliSense bawaan (`Ctrl+Space`)**, snippet siap pakai, dan tombol **Run Script / Run Tests**.
- **Response Inspector & Pencarian (`Ctrl/Cmd+F`):**
  - JSON viewer interaktif dengan syntax highlighting, fold/unfold (`Ctrl/Cmd+Shift+]` Expand All, `Ctrl/Cmd+Shift+[` Collapse All), line numbers, dan line wrap.
  - **Pencarian di Response (`Ctrl/Cmd+F`):** Highlight kata kunci, mode *case-sensitive* (`Aa`), navigasi *Next/Prev* (`Enter` / `Shift+Enter`), dan auto-expand blok JSON yang terlipat.
  - Tab **Headers**, parser `Set-Cookie` di **Cookies**, **Timeline** (TTFB vs Download & rincian ukuran), dan **Test Results**.
- **Built-in MCP Server:** Integrasi AI agent (mode **Live Bridge** & **Direct**), *append-only*, redaksi kredensial otomatis, dan konfigurasi 1-klik dari **Settings → MCP Server**.
- **Tema & Tampilan Modern:** Dukungan tema **System / Light / Dark** dengan titlebar minimalis yang menyatu rapi di Linux, macOS, dan Windows.

---

## Dokumentasi & Pengembangan

Detail teknis (*tech stack*, arsitektur kode, panduan build dari source, testing, dan kontribusi) tersedia lengkap di folder [`docs/`](./docs/README.md):

| Dokumen | Isi |
| --- | --- |
| [docs/README.md](./docs/README.md) | Indeks utama & ringkasan fitur |
| [docs/usage.md](./docs/usage.md) | Panduan penggunaan seluruh fitur & daftar keyboard shortcuts |
| [docs/scripting.md](./docs/scripting.md) | Panduan Pre-request Script & Tests (`tq.*` & kompatibilitas `pm.*`) |
| [docs/mcp.md](./docs/mcp.md) | Panduan integrasi MCP Server untuk AI agent (Claude Desktop, Cursor, dll.) |
| [docs/compatibility.md](./docs/compatibility.md) | Dukungan OS, protokol HTTP, & kompatibilitas Postman v2.1 / Environment |
| [docs/scope.md](./docs/scope.md) | Cakupan fitur saat ini & batasan ruang lingkup proyek |
| [docs/getting-started.md](./docs/getting-started.md) | Prasyarat, menjalankan dev mode, build produksi (termasuk Arch Linux), & testing |
| [docs/architecture.md](./docs/architecture.md) | Tech stack, struktur direktori, inventaris file, alur IPC, & skema database |

---

## Lisensi

Dirilis di bawah lisensi [MIT](./LICENSE) — Copyright (c) 2026 Ach. Fikri, Techthis, and Contributors.
