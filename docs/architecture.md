# Arsitektur & Panduan Pengembangan

Dokumen ini menjelaskan struktur kode, pemisahan komponen, aliran data frontend ↔ Tauri backend, serta skema database SQLite di TireqX.

---

## 1. Struktur Direktori

```text
TireqX/
├── docs/                                # Dokumentasi proyek
├── src/
│   ├── app.css                          # Token @theme, dark mode, dan @layer components reusable
│   ├── routes/
│   │   ├── +layout.ts                   # Konfigurasi prerender/SSR static adapter
│   │   ├── +layout.svelte               # Root layout memuat app.css
│   │   └── +page.svelte                 # Shell utama, shortcut global, modal & toast root
│   └── lib/
│       ├── components/
│       │   ├── ui/                      # Komponen UI generik & reusable (tanpa domain logic)
│       │   │   ├── Dropdown.svelte
│       │   │   ├── EmptyState.svelte
│       │   │   ├── ErrorState.svelte
│       │   │   ├── Icon.svelte
│       │   │   ├── IconButton.svelte
│       │   │   ├── JsonViewer.svelte
│       │   │   ├── Logo.svelte
│       │   │   ├── MethodBadge.svelte
│       │   │   ├── Modal.svelte
│       │   │   ├── PanelHeader.svelte
│       │   │   ├── ResizeHandle.svelte
│       │   │   ├── SearchInput.svelte
│       │   │   ├── TabBar.svelte
│       │   │   ├── ToastContainer.svelte
│       │   │   └── VariableInput.svelte
│       │   └── features/                # Modul komponen berbasis fitur/domain
│       │       ├── collections/         # CollectionsPanel, Export/Import modals
│       │       ├── environments/        # EnvironmentsPanel, EnvironmentEditor
│       │       ├── history/             # HistoryPanel
│       │       ├── request/             # RequestTabs, UrlBar, ConfigArea, Body/Auth/PreRequest editors
│       │       ├── response/            # ResponseArea
│       │       ├── settings/            # SettingsPanel, SettingsView
│       │       └── sidebar/             # Sidebar (rail + resizable drawer)
│       ├── services/
│       │   └── tauri.ts                 # Kontrak tipe & wrapper IPC invoke() Tauri
│       ├── stores/
│       │   ├── requests.ts              # State workspace (tabs, collections, envs, history)
│       │   ├── settings.ts              # State & persistensi AppSettings (localStorage)
│       │   └── toast.ts                 # State notifikasi toast
│       └── utils/
│           ├── collectionExport.ts      # Serializer Postman v2.1 & TireqX JSON
│           ├── collectionImport.ts      # Parser Postman v2.1 & TireqX JSON
│           ├── file.ts                  # Konversi File ↔ Base64 & formatter ukuran
│           ├── json.ts                  # Parser aman & flattener baris JSON collapsible
│           ├── preRequestScript.ts      # Runtime script tq / pm & snippets
│           ├── response.ts              # Parser Set-Cookie, ukuran response, klasifikasi error
│           ├── url.ts                   # Sinkronisasi dua arah URL ↔ Query Params
│           └── variables.ts             # Deteksi trigger {{ & penyisipan autocomplete
└── src-tauri/
    ├── Cargo.toml                       # Dependensi Rust (tauri, reqwest, rusqlite, serde, base64)
    └── src/
        ├── lib.rs                       # Setup DBState & registrasi Tauri invoke commands
        ├── models.rs                    # Struct Serde (camelCase) kontrak IPC
        ├── db.rs                        # Inisialisasi SQLite, migrasi schema, & seed awal
        └── commands/
            ├── http.rs                  # Command send_http_request (reqwest + timing + history)
            └── storage.rs               # Command CRUD SQLite, export file, & storage info
```

---

## 2. Alur Data & IPC Tauri

```text
Svelte Component
   │
   ▼
Svelte Store (src/lib/stores/requests.ts / settings.ts)
   │  1. Jalankan Pre-request Script (tq / pm)
   │  2. Substitusi {{variable}} dari Active Environment
   │  3. Gabungkan konfigurasi HTTP dari appSettings
   ▼
Tauri IPC Wrapper (src/lib/services/tauri.ts → invoke())
   │
   ▼
Rust Command (src-tauri/src/commands/http.rs | storage.rs)
   │  - Validasi URL & eksekusi HTTP via reqwest (TTFB + Download timing)
   │  - Persistensi data via rusqlite (WAL mode, foreign_keys ON)
   ▼
SQLite (tireqx.db) & HttpResponsePayload → kembali ke Store → UI reaktif
```

### Daftar Tauri Commands Terdaftar (`src-tauri/src/lib.rs`)
- **HTTP:** `send_http_request`
- **Collections & Requests:** `get_collections`, `create_collection`, `rename_collection`, `delete_collection`, `save_request`, `rename_request`, `delete_request`
- **Environments:** `get_environments`, `save_environment`, `set_active_environment`, `delete_environment`
- **History:** `get_history`, `clear_history`
- **Utilities:** `save_export_file`, `get_storage_info`

---

## 3. Skema Database SQLite (`tireqx.db`)

Dikelola di `src-tauri/src/db.rs` dengan `PRAGMA foreign_keys = ON` dan `PRAGMA journal_mode = WAL`:

| Tabel | Kolom Utama | Keterangan |
| --- | --- | --- |
| `collections` | `id`, `name`, `sort_order`, `created_at` | Folder koleksi utama. |
| `requests` | `id`, `collection_id` (FK cascade), `name`, `method`, `url`, `params_json`, `headers_json`, `body_type`, `body_content`, `body_config_json`, `auth_json`, `pre_request_script`, `sort_order`, `updated_at` | Request tersimpan. Kolom tambahan dimigrasi otomatis di `migrate_schema()`. |
| `environments` | `id`, `name`, `variables_json`, `is_active`, `updated_at` | Konfigurasi environment dan array variabel JSON. |
| `history` | `id`, `method`, `url`, `status`, `status_text`, `duration_ms`, `size_bytes`, `request_json`, `response_json`, `created_at` | Riwayat eksekusi HTTP (payload Base64 > 2MB dibersihkan sebelum masuk history). |

---

## 4. Konvensi Kode & Styling

1. **Pemisahan Komponen:**
   - Simpan komponen generik tanpa ketergantungan store/domain di `src/lib/components/ui/`.
   - Simpan komponen berbasis fitur di `src/lib/components/features/<domain>/`.
2. **Styling Terpusat (`src/app.css`):**
   - Hindari pengulangan string utilitas Tailwind panjang secara berulang; ekstrak pola umum ke `@layer components` (`.btn-chip`, `.input-box`, `.config-card`, `.kv-table-wrap`, `.segmented-group`, `.toggle-switch`, `.modal-card`, dll.).
   - Gunakan CSS variables pada `@theme` dan override di `:root[data-theme="dark"]` serta `@media (prefers-color-scheme: dark)` agar light/dark mode konsisten.
3. **Svelte 5 Module Exports:**
   - Saat mengekspor `interface` atau `type` dari file `.svelte`, gunakan `<script module lang="ts">`.
4. **Standar Dokumentasi Fungsi:**
   - Setiap fungsi TypeScript/JavaScript harus dilengkapi JSDoc:
     ```ts
     /**
      * Deskripsi singkat fungsi.
      * @param {string} name - Deskripsi parameter.
      * @returns {string} Deskripsi nilai kembalian.
      */
     ```
   - Setiap fungsi Rust harus dilengkapi doc comment `///`.
