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
git clone <url-repositori-tireqx>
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
| `bun run build` | Membangun bundle statis frontend ke folder `build/`. |
| `cargo test --manifest-path src-tauri/Cargo.toml` | Menjalankan unit test Rust (inisialisasi & migrasi SQLite). |
| `bun run tauri build` | Membangun installer / binary desktop produksi (`.deb`, `.AppImage`, `.dmg`, `.msi`, dll.). |

---

## 5. Lokasi Penyimpanan Lokal

### Database SQLite (`tireqx.db`)
TireqX menyimpan database pada direktori *app data* sesuai sistem operasi (identifier: `com.fikri.tireqx`):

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
