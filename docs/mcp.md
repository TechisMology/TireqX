# Integrasi MCP Server (`tireqx mcp`)

TireqX menyertakan **Model Context Protocol (MCP) server** bawaan langsung di dalam binary `tireqx` melalui transport `stdio`. Dengan fitur ini, AI coding agent (seperti **Claude Desktop**, **Cursor**, **Antigravity**, dan MCP client lainnya) dapat membaca koleksi API, menambahkan request/environment baru secara aman (*append-only*), membuka tab di jendela TireqX, hingga mengeksekusi request API dan menganalisis response nyata dengan redaksi rahasia otomatis.

> Untuk detail desain internal lapisan backend (`MCP / Klien Eksternal → Adapter → TireqX Core`) dan isolasi prosesnya, lihat [Arsitektur & Inventaris File](./architecture.md#alur-3-lapis-adapter--isolasi-proses).

---

## 1. Mode Pengoperasian

### A. Mode Direct (Tanpa Menjalankan App Desktop)
```bash
# Default: read + append-only write (tanpa open_request / send_request)
tireqx mcp

# Mode read-only ketat (hanya baca koleksi, request, & daftar nama environment)
tireqx mcp --no-write
```
- Cocok ketika Anda hanya ingin AI agent membaca definisi endpoint atau menambahkan koleksi/request baru ke database lokal.
- **Syarat awal:** Buka aplikasi desktop TireqX minimal sekali agar database (`tireqx.db`) dan kunci enkripsi (`.tireqx.key`) sudah terbentuk. Server MCP tidak pernah membuat database atau kunci baru secara diam-diam.

### B. Mode Live Bridge (Terhubung ke Jendela TireqX Aktif)

**Cara 1 — Lewat UI Settings (direkomendasikan):**
1. Buka aplikasi TireqX seperti biasa dari menu OS / Dock / Start Menu.
2. Masuk ke **Settings → MCP Server**, lalu aktifkan **Enable Live Bridge** (default port `9878`, opsi **Allow Write & Send** dapat disesuaikan).
3. Klik **Copy JSON** pada panel **Client Configuration** untuk menyalin konfigurasi `mcpServers` dengan path executable yang sudah terdeteksi otomatis.

**Cara 2 — Lewat CLI (`--control`):**
1. Jalankan aplikasi desktop TireqX dengan saluran kontrol loopback:
   ```bash
   tireqx --control 9878
   ```
   TireqX akan mendengarkan di `127.0.0.1:9878` dan menulis token acak 256-bit ke file khusus pemilik (`0600`) `.tireqx-control-9878.token` di direktori data aplikasi (file token otomatis dibersihkan saat bridge dimatikan).
2. Hubungkan MCP server ke port tersebut:
   ```bash
   # Penuh: read + append-only write + open_request + send_request
   tireqx mcp --bridge 9878

   # Bridge read-only: read + open_request saja (tanpa write & tanpa send_request)
   tireqx mcp --bridge 9878 --no-write
   ```
- Perubahan koleksi/environment otomatis menyegarkan sidebar UI (`external-change`) hanya saat ada mutasi nyata di SQLite.
- Panggilan `send_request` yang datang paralel dari AI agent diantrekan secara FIFO (`createSerialQueue` di frontend) agar tidak pernah saling menimpa tab aktif (*race condition*).

---

## 2. Daftar MCP Tools

| Tool | Kategori | Ketersediaan | Deskripsi |
| --- | --- | --- | --- |
| `list_collections` | Read | Semua mode | Menampilkan daftar collection & ringkasan request (`id`, `name`, `method`, URL ter-redact). |
| `get_request` | Read | Semua mode | Membaca detail satu request (params, headers, tipe auth, struktur body, flag ada/tidaknya script). Semua nilai literal diganti `[REDACTED]`, placeholder `{{var}}` tetap terlihat. |
| `list_environments` | Read | Semua mode | Menampilkan daftar environment, status aktif, dan nama variabel saja (`hasValue`), **tanpa** nilai variabel. |
| `ensure_collection` | Write (append-only) | Tanpa `--no-write` | Mencari atau membuat collection baru. Jika nama (case-insensitive) sudah ada dan `ifExists` belum dipilih, mengembalikan `confirmation_required` tanpa mengubah DB agar agent bertanya dulu ke pengguna. |
| `save_request` | Write (append-only) | Tanpa `--no-write` | Menambahkan request baru ke collection. Menolak duplikat `(name, method, url)` dan menolak kredensial literal di URL, auth, atau header sensitif. |
| `create_environment` | Write (append-only) | Tanpa `--no-write` | Membuat environment baru dalam keadaan non-aktif (`isActive: false`) dengan transaksi atomik dan ID ber-prefix proses (`env-mcp<pid>`). Tidak pernah mengubah environment lama. |
| `open_request` | Live Window | `--bridge` | Membuka request tersimpan ke tab di jendela TireqX tanpa mengirimnya. |
| `send_request` | Live Window + Network | `--bridge` (tanpa `--no-write`) | Membuka request tersimpan, menekan Send (memakai environment aktif, pre-request script, dan test script), lalu mengembalikan status, header, body, dan hasil test yang sudah di-redact. Menolak tab yang masih memiliki editan belum disimpan (*dirty*). |

---

## 3. Contoh Konfigurasi MCP Client

### Claude Desktop / Cursor / MCP Client Umum (`mcpServers`)

**Mode Live Bridge (direkomendasikan saat pengembangan aktif):**
```json
{
  "mcpServers": {
    "tireqx": {
      "command": "tireqx",
      "args": ["mcp", "--bridge", "9878"]
    }
  }
}
```

**Mode Direct Read-Only (paling konservatif):**
```json
{
  "mcpServers": {
    "tireqx": {
      "command": "tireqx",
      "args": ["mcp", "--no-write"]
    }
  }
}
```

> **Tip Path Binary:** Jika `tireqx` belum ada di `PATH` (mis. di macOS), gunakan path absolut seperti `/Applications/TireqX.app/Contents/MacOS/tireqx` atau path hasil install di OS Anda.

---

## 4. Kebijakan Keamanan & Redaksi

Karena output MCP diteruskan oleh agent ke model AI, TireqX menerapkan pertahanan berlapis:

1. **Append-Only (Tidak Bisa Edit/Hapus Data Lama):** Tidak ada tool untuk mengubah atau menghapus collection, request, maupun environment yang sudah ada.
2. **Penolakan Kredensial Literal:** `save_request` menolak token/password/API key literal pada `auth`, header sensitif (`Authorization`, `Cookie`, `X-API-Key`, dll.), dan `user:pass@host` di URL — agent wajib memakai placeholder `{{variable}}`.
3. **Redaksi Ketat pada Read Tools:**
   - URL: menyembunyikan kredensial authority, nilai query string, dan fragment (`#...`).
   - Headers: hanya meloloskan header aman (`accept`, `accept-encoding`, `accept-language`, `cache-control`, `content-type`, `user-agent`); lainnya di-redact kecuali `{{placeholder}}`.
   - Body: JSON mempertahankan struktur & `{{placeholder}}`, sementara literal string/angka diganti `[REDACTED]`. Raw body, file binary, dan isi script tidak pernah dikirim.
   - Environments: hanya nama variabel & boolean `hasValue` yang dikembalikan.
4. **Redaksi pada Response `send_request`:**
   - Header response sensitif (`Set-Cookie`, `Authorization`, kunci berpola token/secret) diganti `[REDACTED]`.
   - Body JSON: nilai di bawah key sensitif (`token`, `secret`, `password`, `passwd`, `apikey`, `authorization`, `cookie`, `privatekey`, `jwt`) dan seluruh string JWT (`eyJ*.*.*`) diganti `[REDACTED]`.
   - Body non-JSON (`text/plain`, HTML, XML, JSON terpotong): token JWT dan literal `Bearer <token>` otomatis diganti `[REDACTED]`.
   - Ukuran body yang dikembalikan ke model dibatasi maksimal **20.000 karakter** (sementara jendela desktop tetap menampilkan response penuh).
5. **Autentikasi Saluran Kontrol (`--control`):**
   - Hanya bind ke `127.0.0.1` (tidak dapat diakses dari jaringan).
   - Menggunakan token acak 256-bit per port dalam file `.tireqx-control-<port>.token` (`chmod 0600`) yang diperiksa lewat perbandingan hash SHA-256 — halaman web lokal pun tidak dapat memanggil port ini.
6. **Integritas Kunci & Database:**
   - Server MCP selalu memverifikasi `.tireqx.key` terhadap seluruh data terenkripsi sebelum menjawab agar kunci yang salah langsung dilaporkan sebagai error.
   - Opsi CLI tak dikenal (mis. typo `--no-wirte`) langsung mengembalikan error dan menolak menjalankan server.
   - Berjalan di proses terpisah dari aplikasi desktop sehingga kegagalan pada proses MCP tidak memengaruhi stabilitas jendela TireqX.

---

## 5. Catatan Platform

- **Pemisahan Database Dev vs Production:**
  - Build debug (`cargo run` / `bun run tauri dev`) menggunakan `tireqx-dev.db`.
  - Build release (`tireqx`) menggunakan `tireqx.db`.
  - Pastikan mode binary `tireqx mcp` cocok dengan aplikasi yang Anda gunakan, atau pakai mode `--bridge` agar seluruh operasi berjalan langsung di dalam proses aplikasi desktop yang aktif.
- **Windows (`windows_subsystem = "windows"`):**
  - Saat dipanggil oleh MCP client melalui redirected `stdin`/`stdout` pipe, `tireqx mcp` berjalan normal. Namun jika dijalankan manual di PowerShell/CMD untuk debugging, output `stderr` tidak muncul di konsol karena binary release memakai subsystem GUI Windows.
