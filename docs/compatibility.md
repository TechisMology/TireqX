# Kompatibilitas

Dokumen ini merinci dukungan sistem operasi, runtime, protokol HTTP, serta tingkat kompatibilitas TireqX dengan format dan script **Postman**.

---

## 1. Sistem Operasi & Runtime

| Target | Dukungan | Catatan |
| --- | --- | --- |
| **Linux (x86_64 / ARM64)** | Penuh | Menggunakan WebKitGTK melalui Tauri v2. |
| **macOS (Apple Silicon / Intel)** | Penuh | Menggunakan WKWebView melalui Tauri v2. |
| **Windows 10 / 11** | Penuh | Menggunakan WebView2 melalui Tauri v2. |
| **Browser Dev (`bun run dev`)** | Terbatas (UI Preview) | Antarmuka dapat dibuka di browser untuk pengembangan UI, namun **HTTP runner (`reqwest`)** dan **persistensi SQLite (`rusqlite`)** hanya berjalan di runtime desktop Tauri (`bun run tauri dev`). |

### Versi Toolchain Utama
- **Frontend:** SvelteKit `^2.9.0`, Svelte `^5.0.0`, Vite `^6.0.3`, Tailwind CSS `^4.0.0`, TypeScript `~5.6.2`
- **Desktop & Backend:** Tauri `v2`, Rust Edition `2021`, `reqwest 0.12` (`rustls-tls`), `rusqlite 0.32` (`bundled`)

---

## 2. Kompatibilitas Protokol HTTP & Jaringan

| Fitur | Status | Detail |
| --- | --- | --- |
| HTTP/1.1 & HTTP/2 | Didukung | Diaktifkan pada `reqwest` (`http2` feature). |
| HTTPS / TLS | Didukung | Menggunakan `rustls-tls`. Verifikasi sertifikat dapat dimatikan di **Settings → Request & HTTP** untuk server lokal *self-signed*. |
| Kompresi Response | Didukung | Dekompresi otomatis `gzip`, `deflate`, dan `brotli`. |
| Redirect 3xx | Didukung | Dapat diatur aktif/nonaktif dan batas maksimal (`1–50`) di Settings. |
| Multipart File Upload | Didukung | File dibaca dari input WebView ke Base64 lalu didekode ke byte biner di Rust. |
| Binary Payload | Didukung | Mengirim raw bytes dengan `Content-Type` sesuai MIME file (default `application/octet-stream`). |
| Scheme URL | `http://`, `https://` | URL tanpa protokol otomatis diasumsikan `http://`. Scheme lain ditolak demi keamanan. |

---

## 3. Kompatibilitas Postman Collection (Import & Export)

TireqX mendukung impor dan ekspor **Postman Collection v2.1** (`https://schema.getpostman.com/json/collection/v2.1.0/collection.json`) serta format native **TireqX JSON** (`*.tireqx.json`).

### Tabel Pemetaan Fitur Postman v2.1

| Fitur Postman | Import ke TireqX | Export ke Postman v2.1 | Catatan |
| --- | --- | --- | --- |
| Nama Collection & Request | Penuh | Penuh | — |
| HTTP Method & URL | Penuh | Penuh | Mendukung `url` berupa string maupun objek `{ raw, protocol, host, path, query }`. |
| Query Parameters (`query`) | Penuh | Penuh | Termasuk status `disabled` dan `description`. |
| Request Headers (`header`) | Penuh | Penuh | Termasuk status `disabled` dan `description`. |
| Body `raw` (JSON, XML, HTML, JS, Text) | Penuh | Penuh | Mendeteksi `options.raw.language` dan header `Content-Type`. |
| Body `urlencoded` | Penuh | Penuh | — |
| Body `formdata` (Text & File) | Sebagian | Sebagian | Field teks penuh. Field file menyimpan nama file (`src`), namun konten file lokal harus dipilih ulang karena batasan keamanan WebView. |
| Body `file` (Binary) | Sebagian | Sebagian | Metadata nama file diimpor/ekspor; isi file biner harus dipilih ulang saat mengirim. |
| Auth `bearer`, `basic`, `apikey` | Penuh | Penuh | Termasuk penempatan `apikey` (`header` / `query`). |
| Auth `oauth2`, `digest`, `awsv4` | Belum didukung | Tidak diekspor | Akan fallback ke `No Auth` saat diimpor. |
| Pre-request Script (`event: prerequest`) | Penuh | Penuh | Diekspor/diimpor melalui `event[].script.exec`. |
| Test Script (`event: test`) | Penuh | Penuh | Diekspor/diimpor melalui `event[].script.exec` (`listen: "test"`). |
| Folder Bersarang (`item[]` di dalam `item[]`) | Diratakan | Datar | Saat impor, nama folder digabung sebagai prefix (`Folder / Request`). |

---

## 4. Kompatibilitas Scripting (`tq.*` vs `pm.*`)

API resmi TireqX adalah **`tq`**, namun objek **`pm`** disediakan sebagai alias penuh agar script Pre-request maupun Tests yang ditulis untuk Postman dapat berjalan langsung tanpa perubahan untuk fitur berikut:

| API TireqX (`tq`) | Alias Postman (`pm`) | Status |
| --- | --- | --- |
| `tq.env.get / set / unset / has / toObject` | `pm.environment.get / set / unset / has / toObject` | Penuh |
| `tq.vars.get / set / unset / toObject` | `pm.variables.get / set / unset / toObject` | Penuh |
| `tq.request.url` & `tq.request.method` | `pm.request.url` & `pm.request.method` | Penuh |
| `tq.request.headers.get / has / add / upsert / remove` | `pm.request.headers.get / has / add / upsert / remove` | Penuh |
| `tq.request.params.get / set / remove` | `pm.request.params.get / set / remove` | Penuh |
| `tq.test(name, fn)` | `pm.test(name, fn)` | Penuh (sync & async) |
| `tq.expect(actual)` (Chai-style assertions) | `pm.expect(actual)` | Penuh (`equal`, `eql`, `include`, `above`, `below`, `property`, `lengthOf`, `a/an`, `match`, `oneOf`, `.not`, `.deep`, dll.) |
| `tq.response` (`code`, `status`, `responseTime`, `json()`, `text()`, `headers`, `to.have.status/header/jsonBody`, `to.be.ok`) | `pm.response` | Penuh |
| `console.log / warn / error` | `console.log / warn / error` | Penuh |
| `pm.sendRequest(...)` / `require('crypto-js')` | — | Belum didukung (gunakan Web `crypto.subtle` + `async/await`). |

---

## 5. Kompatibilitas Database SQLite

Database lokal `tireqx.db` mendukung **migrasi skema otomatis** (`migrate_schema` di `src-tauri/src/db.rs`). Ketika aplikasi diperbarui ke versi dengan kolom baru (seperti `body_config_json`, `auth_json`, `pre_request_script`, `test_script`, dan `settings_json`), TireqX otomatis menambahkan kolom melalui `ALTER TABLE` tanpa menghapus data lama.
