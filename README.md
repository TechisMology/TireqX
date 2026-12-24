<p align="center">
  <img src="static/tireqx.png" alt="TireqX Logo" width="140" />
</p>

<h1 align="center">TireqX</h1>

<p align="center">
  <strong>Local-first, lightweight desktop API client</strong> built with SvelteKit 2, Svelte 5, Tailwind CSS v4, Tauri v2, and Rust.
</p>

<p align="center">
  <em>Fast native HTTP runner (<code>reqwest</code>), local encrypted SQLite storage (<code>rusqlite</code>), Postman v2.1 &amp; <code>pm.*</code> compatibility — no cloud account required.</em>
</p>

<p align="center">
  <a href="https://github.com/TechisMology/TireqX/releases">
    <img src="https://img.shields.io/github/v/release/TechisMology/TireqX?include_prereleases&style=flat-square&color=6366F1&label=Release" alt="Latest Release" />
  </a>
  <a href="https://github.com/TechisMology/TireqX/releases">
    <img src="https://img.shields.io/github/downloads/TechisMology/TireqX/total?style=flat-square&color=16A34A&label=Downloads" alt="Total Downloads" />
  </a>
  <a href="./LICENSE">
    <img src="https://img.shields.io/github/license/TechisMology/TireqX?style=flat-square&color=0F172A&label=License" alt="MIT License" />
  </a>
  <img src="https://img.shields.io/badge/Platform-Linux%20%7C%20Arch%20%7C%20macOS%20%7C%20Windows-475569?style=flat-square" alt="Supported Platforms" />
</p>

<p align="center">
  <a href="https://github.com/TechisMology/TireqX/releases"><strong>Download Latest Release</strong></a>
  &nbsp;·&nbsp;
  <a href="./docs/README.md">Documentation</a>
  &nbsp;·&nbsp;
  <a href="https://github.com/TechisMology/TireqX/issues">Report Bug</a>
</p>

---

## Download

Unduh installer terbaru sesuai sistem operasi Anda melalui halaman **[GitHub Releases](https://github.com/TechisMology/TireqX/releases)**:

| Platform | Format Paket | Cara Install Singkat |
| --- | --- | --- |
| **Linux (Debian / Ubuntu)** | `.deb` | `sudo dpkg -i TireqX_*.deb` |
| **Linux (Fedora / RHEL)** | `.rpm` | `sudo rpm -i TireqX-*.rpm` |
| **Linux (Universal)** | `.AppImage` | `chmod +x TireqX_*.AppImage && ./TireqX_*.AppImage` |
| **Arch Linux / CachyOS / EndeavourOS** | `.pkg.tar.zst` | `sudo pacman -U tireqx-*.pkg.tar.zst` |
| **macOS (Apple Silicon & Intel)** | `aarch64.dmg` / `x64.dmg` | Buka `.dmg` lalu tarik **TireqX** ke folder **Applications** |
| **Windows (x64)** | `-setup.exe` / `.msi` | Jalankan installer lalu ikuti panduan instalasi |

### Verifikasi Checksum (`SHA256SUMS.txt`)
Setiap rilis dilengkapi file `SHA256SUMS.txt` untuk memastikan integritas file:
```bash
sha256sum -c SHA256SUMS.txt
```

> **Catatan Windows & macOS:** Build beta awal belum menggunakan sertifikat *code-signing*. Di Windows pilih **More info → Run anyway** pada SmartScreen; di macOS izinkan aplikasi lewat **System Settings → Privacy & Security** (atau `xattr -cr /Applications/TireqX.app`).

---

## Fitur Utama

- **Native Rust HTTP Client (`reqwest`):** Mendukung `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `HEAD`, `OPTIONS`, HTTP/2, dekompresi otomatis (`gzip`, `deflate`, `brotli`), TLS (`rustls`), kontrol SSL verification, redirect policy, timeout, dan custom `User-Agent`.
- **Request Builder Lengkap:**
  - Multi-tab workspace dengan sinkronisasi dua arah **URL ↔ Query Params**.
  - **Body:** `none`, `JSON` (validasi + Beautify), `form-data` (Text & File upload), `x-www-form-urlencoded`, `raw` (Text/XML/HTML/JS), dan `binary`.
  - **Authorization:** `No Auth`, `Bearer Token`, `Basic Auth`, dan `API Key` (`Header` / `Query`).
  - **Per-Request Settings:** Override timeout, SSL verification, redirects, User-Agent, dan history per request (*Inherit* dari global App Settings).
  - **Aksi Cepat Request:** `Save As...`, `Copy as cURL`, `Copy Resolved URL`, `Clear Response`, dan `Reset Request`.
- **JavaScript Scripting (`tq.*` & Kompatibilitas Postman `pm.*`):**
  - **Pre-request Script** & **Tests (Post-response)** dengan `tq.test`, Chai-style `tq.expect`, `tq.response`, `tq.env`, `tq.vars`, dukungan `async/await`, snippet bawaan, **Run Script / Run Tests**, dan **built-in JS IntelliSense (`Ctrl+Space`)**.
- **Environments & Autocomplete `{{variable}}`:** Editor environment penuh di halaman utama, aktivasi cepat, substitusi variabel otomatis, dan popup suggestion saat mengetik `{{`.
- **Collections & Import/Export:** CRUD collection/request, pencarian cepat (`Ctrl/Cmd+K`), serta impor & ekspor format **Postman Collection v2.1** (termasuk script `prerequest` & `test`) dan **TireqX JSON**.
- **Response Inspector:** JSON viewer interaktif (expand/collapse object & array, syntax highlighting, line numbers, wrap), **Headers**, parser `Set-Cookie` di **Cookies**, **Timeline** (TTFB vs Download & rincian ukuran), serta tab **Test Results**.
- **Keamanan Local-First:**
  - Seluruh data tersimpan di SQLite lokal (`tireqx.db`) dengan enkripsi **AES-256-GCM** (`ring`) untuk kredensial Auth & variabel Environment.
  - Hak akses direktori & file ketat (`0700` / `0600` di Linux/macOS), redaksi otomatis header/token sensitif pada riwayat (`history`), dan WebView CSP.
- **Desktop UX Lintas Platform:** Slim frameless titlebar dengan sudut melengkung di Linux/Windows, `Overlay` titlebar native di macOS (tanpa Private API), dukungan tema **System / Light / Dark**, serta paket rilis otomatis untuk **Linux (`.deb`, `.rpm`, `.AppImage`)**, **Arch Linux (`.pkg.tar.zst`)**, **macOS (Apple Silicon & Intel `.dmg`)**, dan **Windows (`.msi`, `.exe`)**.

---

## Tech Stack

| Layer | Teknologi |
| --- | --- |
| **Frontend** | SvelteKit 2, Svelte 5, TypeScript, Tailwind CSS v4, Vite 6 |
| **Desktop Runtime** | Tauri v2 |
| **Backend & HTTP** | Rust (Edition 2021), `reqwest 0.12` (`rustls-tls`), `ring 0.17` (AES-256-GCM) |
| **Database** | SQLite via `rusqlite 0.32` (`bundled`, WAL mode) |
| **Tooling & CI** | Bun, `makepkg` (Arch `PKGBUILD`), GitHub Actions Multi-OS Release + `SHA256SUMS.txt` |

---

## Mulai Cepat

### Prasyarat
- **Bun** (`>= 1.1`)
- **Rust & Cargo** (`stable`)
- Dependensi sistem Tauri v2 (lihat detail per OS di [docs/getting-started.md](./docs/getting-started.md))

### Menjalankan Secara Lokal
```bash
git clone https://github.com/TechisMology/TireqX.git
cd TireqX
bun install

# Jalankan aplikasi desktop Tauri
bun run tauri dev
```

### Build Produksi & Utilitas
```bash
# Type check SvelteKit + TypeScript
bun run check

# Build bundle Tauri (Linux .deb/.rpm/.AppImage, macOS .dmg, Windows .msi/.exe)
bun run tauri build

# Build paket native Arch Linux (.pkg.tar.zst)
bun run build:arch

# Generate SHA256SUMS.txt untuk seluruh hasil build lokal
bun run release:checksums

# Sinkronisasi / cek versi manifest (package.json, Cargo.toml, tauri.conf.json, PKGBUILD)
bun run version:check
bun run version:bump 0.2.0
```

---

## Dokumentasi

Dokumentasi lengkap tersedia di folder [`docs/`](./docs/README.md):

| Dokumen | Isi |
| --- | --- |
| [docs/README.md](./docs/README.md) | Indeks utama & ringkasan fitur |
| [docs/getting-started.md](./docs/getting-started.md) | Prasyarat, instalasi, build (termasuk Arch Linux), & lokasi SQLite |
| [docs/usage.md](./docs/usage.md) | Panduan penggunaan seluruh fitur & daftar keyboard shortcuts |
| [docs/scripting.md](./docs/scripting.md) | Panduan Pre-request Script & Tests (`tq.*` & alias `pm.*`) |
| [docs/compatibility.md](./docs/compatibility.md) | Kompatibilitas OS, protokol HTTP, Postman Collection v2.1, & SQLite |
| [docs/scope.md](./docs/scope.md) | Skop fitur versi saat ini & roadmap pengembangan |
| [docs/architecture.md](./docs/architecture.md) | Arsitektur, inventaris lengkap seluruh file, alur IPC, & skema database |

---

## Lisensi

Dirilis di bawah lisensi [MIT](./LICENSE).
