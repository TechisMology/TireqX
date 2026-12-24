# Instalasi & Menjalankan Secara Lokal

Panduan ini menjelaskan cara menyiapkan environment pengembangan, menjalankan TireqX sebagai aplikasi desktop, dan membuat build produksi.

---

## 1. Prasyarat

Pastikan perangkat Anda telah terpasang:

1. **Bun** (`>= 1.1`) — package manager & script runner frontend ([bun.sh](https://bun.sh)).
2. **Rust & Cargo** (`stable`, direkomendasikan `>= 1.80`) — melalui [rustup.rs](https://rustup.rs).
3. **System Dependencies Tauri v2:**
   - **Linux (Ubuntu/Debian):**
     ```bash
     sudo apt update
     sudo apt install -y libwebkit2gtk-4.1-dev build-essential curl wget file \
       libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev
     ```
   - **Linux (Arch / Manjaro):**
     ```bash
     sudo pacman -S --needed webkit2gtk-4.1 base-devel curl wget file openssl appmenu-gtk-module libappindicator-gtk3 librsvg
     ```
   - **macOS:** Xcode Command Line Tools (`xcode-select --install`).
   - **Windows:** Microsoft Visual Studio C++ Build Tools dan WebView2 Runtime.

> **Catatan SQLite:** TireqX menggunakan `rusqlite` dengan fitur `bundled`, sehingga tidak memerlukan instalasi library `libsqlite3` eksternal di sistem.

---

## 2. Instalasi Dependensi

Clone repositori lalu pasang dependensi frontend:

```bash
git clone https://github.com/TechisMology/TireqX.git
cd TireqX
bun install
```

---

## 3. Menjalankan Aplikasi

### Mode Desktop Tauri (Direkomendasikan)
Menjalankan server Vite (`http://localhost:1420`) sekaligus membuka jendela desktop Tauri dengan backend Rust (`reqwest` + SQLite):

```bash
bun run tauri dev
```

### Mode Browser Preview (Hanya UI)
Jika hanya ingin mengecek tampilan UI di browser tanpa fitur kirim HTTP & SQLite:

```bash
bun run dev
```

---

## 4. Pemeriksaan, Test, & Build Produksi

| Perintah | Fungsi |
| --- | --- |
| `bun run check` | Sinkronisasi SvelteKit dan pemeriksaan tipe TypeScript/Svelte (`svelte-check`). |
| `bun run test` | Menjalankan seluruh unit/integration test frontend (`bun test`) dan backend Rust (`cargo test`). |
| `bun run build` | Membangun bundle statis frontend ke folder `build/`. |
| `bun run tauri build` | Membangun installer / binary desktop produksi (`.deb`, `.AppImage`, `.dmg`, `.msi`, dll.). |
| `bun run build:arch` | Membangun paket native Arch Linux (`.pkg.tar.zst`) menggunakan `packaging/arch/PKGBUILD`. |
| `bun run release:checksums` | Menghasilkan `SHA256SUMS.txt` untuk seluruh artefak rilis hasil build lokal. |

### Build & Install Native di Arch-based Linux (`.pkg.tar.zst`)
Untuk distro berbasis Arch (Arch, EndeavourOS, CachyOS, Manjaro, Garuda), TireqX menyediakan `PKGBUILD` siap pakai yang langsung memasang binary `/usr/bin/tireqx`, ikon `hicolor` (`32`–`512px`), dan `tireqx.desktop` (`StartupWMClass=tireqx` agar logo tampil otomatis di KDE/GNOME Wayland):

```bash
# Hanya build file paket .pkg.tar.zst (di packaging/arch/)
bun run build:arch

# Atau langsung build & install ke sistem:
cd packaging/arch && makepkg -si
```

> Jika membangun `.AppImage` di Arch dan menemui error `strip` dari `linuxdeploy`, jalankan dengan `NO_STRIP=true bun run tauri build --bundles appimage`.

---

## 5. Lokasi Penyimpanan Lokal

### Database SQLite (`tireqx.db` / `tireqx-dev.db`)
TireqX menyimpan database pada direktori *app data* sesuai sistem operasi (identifier: `com.fikri.tireqx`). Saat mode development (`bun run tauri dev`), database dipisahkan ke `tireqx-dev.db` agar tidak tercampur dengan `tireqx.db` milik aplikasi produksi:

- **Linux:** `~/.local/share/com.fikri.tireqx/tireqx.db`
- **macOS:** `~/Library/Application Support/com.fikri.tireqx/tireqx.db`
- **Windows:** `%APPDATA%\com.fikri.tireqx\tireqx.db`

Anda juga dapat melihat path pasti dan ukuran file database langsung di dalam aplikasi melalui **Settings → Data & Storage**.

### Preferensi UI & Settings
Pengaturan tampilan, lebar drawer sidebar, dan konfigurasi HTTP client disimpan di `localStorage` WebView dengan key `tireqx.settings` dan `drawerWidth`.

---

## 6. Troubleshooting Singkat

- **Asset 404 / cache lama di Linux WebKitGTK saat refactor file:**
  Hapus cache WebView lokal lalu jalankan ulang `bun run tauri dev`:
  ```bash
  rm -rf ~/.local/share/com.fikri.tireqx/WebKitCache ~/.local/share/com.fikri.tireqx/CacheStorage
  ```
- **Error sertifikat HTTPS pada server lokal (`self-signed certificate`):**
  Buka **Settings → Request & HTTP** lalu matikan **SSL Certificate Verification**.
