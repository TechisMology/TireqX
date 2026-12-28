# Arsitektur & Inventaris File

Dokumen ini menjelaskan arsitektur keseluruhan TireqX, inventaris lengkap fungsi setiap file di frontend SvelteKit maupun backend Rust/Tauri, alur data IPC, skema database SQLite, dan konvensi pengembangan.

---

## 1. Struktur Direktori Lengkap

```text
TireqX/
├── LICENSE                                          # Lisensi open-source MIT (Ach. Fikri, Techthis, & Contributors)
├── README.md                                        # Ringkasan singkat proyek di root repo
├── desain.md                                        # Catatan spesifikasi & referensi desain UI awal
├── bunfig.toml                                      # Konfigurasi Bun test preload untuk kompilasi .svelte
├── package.json                                     # Dependensi frontend & npm/bun scripts
├── svelte.config.js                                 # Konfigurasi SvelteKit static adapter
├── vite.config.js                                   # Konfigurasi Vite + Tailwind CSS v4 + Tauri dev server
├── tsconfig.json                                    # Konfigurasi TypeScript frontend
├── .agents/
│   └── skills/
│       └── tireqx-testing/
│           └── SKILL.md                             # Skill standar pengujian & konvensi kontributor
├── .github/
│   └── workflows/
│       ├── ci.yml                                   # CI PR & push main (version:check, svelte-check, build, FE + Rust tests)
│       └── release.yml                              # CI/CD build multi-OS (Linux/Arch/macOS/Win) + SHA256SUMS
├── docs/                                            # Dokumentasi proyek
│   ├── README.md                                    # Indeks utama & ringkasan fitur TireqX
│   ├── scope.md                                     # Skop fitur tersedia, roadmap, & out-of-scope
│   ├── compatibility.md                             # Dukungan OS, HTTP, Postman v2.1, & tq/pm
│   ├── getting-started.md                           # Panduan instalasi, dev, build, & lokasi DB
│   ├── usage.md                                     # Panduan penggunaan lengkap seluruh fitur UI
│   ├── scripting.md                                 # Referensi API scripting tq & pm (Pre-request & Tests)
│   ├── mcp.md                                       # Panduan penggunaan MCP server, daftar tool, & kebijakan redaksi
│   └── architecture.md                              # Arsitektur, struktur file, IPC, & skema SQLite
├── packaging/
│   └── arch/
│       ├── PKGBUILD                                 # Resep build paket native Arch Linux (.pkg.tar.zst)
│       └── tireqx.desktop                           # Desktop entry Arch dengan StartupWMClass=tireqx
├── scripts/
│   ├── bump-version.sh                              # Sinkronisasi & validasi versi across manifests
│   └── checksums.sh                                 # Generator SHA256SUMS.txt untuk artefak rilis
├── tests/                                           # Suite unit test utilitas & komponen Svelte (`bun test`)
│   ├── bun-test.d.ts                                # Deklarasi tipe `bun:test` & plugin Bun untuk svelte-check
│   ├── setup/
│   │   └── svelte-plugin.ts                         # Preload plugin kompilasi file `.svelte` saat `bun test`
│   ├── components/
│   │   ├── KeyValueTable.test.ts                    # Unit test komponen KeyValueTable.svelte
│   │   ├── MethodBadge.test.ts                      # Unit test komponen MethodBadge.svelte
│   │   ├── ResponseArea.test.ts                     # Unit test komponen ResponseArea.svelte
│   │   ├── TabBar.test.ts                           # Unit test komponen TabBar.svelte
│   │   └── UrlBar.test.ts                           # Unit test komponen UrlBar.svelte
│   ├── asyncQueue.test.ts                           # Test antrean FIFO serialisasi bridged send_request
│   ├── collections.test.ts                          # Test roundtrip export/import Postman v2.1 & TireqX JSON (termasuk nested folders)
│   ├── curlImport.test.ts                           # Test parser Import cURL (quotes, flags, auth, body, settings)
│   ├── environmentTransfer.test.ts                  # Test import/export Postman Env/Globals & TireqX Env serta redaksi secret
│   ├── json_response_curl.test.ts                   # Test json.ts, response.ts, dan curl.ts
│   ├── mcpConfig.test.ts                            # Test generator konfigurasi MCP (Live Bridge & Direct)
│   ├── responseSearch.test.ts                       # Test pencarian Response Viewer (Ctrl+F), segment highlight, & auto-expand JSON
│   ├── scripts.test.ts                              # Test preRequestScript, testScript, & scriptHints
│   ├── sessionState.test.ts                         # Test persistensi & pemulihan tab workspace terakhir
│   ├── url.test.ts                                  # Test sinkronisasi dua arah URL ↔ Query Params
│   └── variables.test.ts                            # Test deteksi & penyisipan autocomplete {{var}}
├── src/
│   ├── app.d.ts                                     # Deklarasi tipe global compile-time (__APP_VERSION__)
│   ├── app.html                                     # Template HTML utama SvelteKit
│   ├── app.css                                      # Token @theme, dark mode, & @layer components reusable
│   ├── routes/
│   │   ├── +error.svelte                            # Halaman fallback error boundary dengan Reload & Copy
│   │   ├── +layout.ts                               # Konfigurasi prerender / SSR off untuk static SPA Tauri
│   │   ├── +layout.svelte                           # Root layout yang memuat app.css
│   │   └── +page.svelte                             # Shell aplikasi, shortcut global, modal & toast root
│   └── lib/
│       ├── components/
│       │   ├── ui/                                  # 17 komponen UI generik & reusable (tanpa domain logic)
│       │   │   ├── Dropdown.svelte                  # Popover dropdown klik-luar & tombol Esc
│       │   │   ├── EmptyState.svelte                # Placeholder kosong (ikon + pesan)
│       │   │   ├── ErrorState.svelte                # Tampilan status error generik
│       │   │   ├── Icon.svelte                      # Kumpulan ikon SVG inline ringan
│       │   │   ├── IconButton.svelte                # Tombol ikon standar (ghost / outline / primary)
│       │   │   ├── JsCodeEditor.svelte              # Editor JS + gutter baris + IntelliSense Ctrl+Space
│       │   │   ├── JsonViewer.svelte                # Viewer JSON collapsible & syntax highlighting
│       │   │   ├── Logo.svelte                      # Identitas logo TireqX
│       │   │   ├── MethodBadge.svelte               # Badge warna metode HTTP (fixedWidth opsional)
│       │   │   ├── Modal.svelte                     # Dialog modal reusable (backdrop, header, footer)
│       │   │   ├── PanelHeader.svelte               # Header seragam panel sidebar + slot actions
│       │   │   ├── ResizeHandle.svelte              # Pegangan drag resize horizontal/vertikal
│       │   │   ├── SearchInput.svelte               # Input pencarian + badge shortcut + tombol clear
│       │   │   ├── TabBar.svelte                    # Strip tab horizontal + tombol panah overflow
│       │   │   ├── TitleBar.svelte                  # Custom frameless titlebar tipis ala VS Code/Postman
│       │   │   ├── ToastContainer.svelte            # Kontainer notifikasi toast (success/error/info)
│       │   │   └── VariableInput.svelte             # Input teks dengan autocomplete variabel {{...}}
│       │   └── features/                            # 21 komponen berbasis domain fitur
│       │       ├── collections/
│       │       │   ├── CollectionsPanel.svelte      # Sidebar tree collections, nested folders, CRUD, & pencarian Ctrl+K
│       │       │   ├── ExportCollectionModal.svelte # Modal ekspor Postman v2.1 / TireqX JSON (hierarki folder terjaga)
│       │       │   ├── FolderTreeBranch.svelte      # Komponen rekursif tree multi-level subfolder & request
│       │       │   └── ImportCollectionModal.svelte # Modal impor file/paste JSON & Paste cURL + preview
│       │       ├── environments/
│       │       │   ├── EnvironmentEditor.svelte     # Editor variabel Environment & Globals (Secret masking + Export)
│       │       │   ├── EnvironmentsPanel.svelte     # Sidebar Globals, daftar environment, aktivasi cepat, & Import/Export
│       │       │   ├── ExportEnvironmentModal.svelte# Modal ekspor Postman Environment / TireqX JSON (opsi redact secret)
│       │       │   └── ImportEnvironmentModal.svelte# Modal impor file/paste Postman Env/Globals & TireqX Env JSON
│       │       ├── history/
│       │       │   └── HistoryPanel.svelte          # Sidebar riwayat eksekusi HTTP dari SQLite
│       │       ├── request/
│       │       │   ├── AuthEditor.svelte            # Editor Authorization (Bearer, Basic, API Key)
│       │       │   ├── BodyEditor.svelte            # Editor Body (JSON, form-data, urlencoded, raw, binary)
│       │       │   ├── ConfigArea.svelte            # Panel 7 tab konfigurasi request + Save & menu aksi
│       │       │   ├── FormDataTable.svelte         # Tabel multipart form-data (Text & File Base64)
│       │       │   ├── KeyValueTable.svelte         # Tabel key-value Params, Headers, & urlencoded
│       │       │   ├── ManageCookiesModal.svelte    # Modal Manage Cookies (lihat, tambah, edit, hapus per domain)
│       │       │   ├── PreRequestEditor.svelte      # Tab Pre-request Script + snippets & Run Script
│       │       │   ├── RequestSettingsEditor.svelte # Tab Settings override per-request (Inherit/Custom)
│       │       │   ├── RequestTabs.svelte           # Bar tab atas, pemilih Environment, & menu Workspace
│       │       │   ├── SaveRequestModal.svelte      # Modal Save Request & Save Request As
│       │       │   ├── TestsEditor.svelte           # Tab Tests (post-response) + snippets & Run Tests
│       │       │   └── UrlBar.svelte                # Dropdown HTTP method, URL input, & tombol Send
│       │       ├── response/
│       │       │   └── ResponseArea.svelte          # Panel Response, Headers, Cookies, Timeline, & Test Results
│       │       ├── settings/
│       │       │   ├── SettingsPanel.svelte         # Sidebar navigasi kategori App Settings
│       │       │   └── SettingsView.svelte          # Halaman pengaturan global, shortcuts, & info SQLite
│       │       └── sidebar/
│       │           └── Sidebar.svelte               # Navigation rail kiri + drawer resizable
│       ├── services/
│       │   └── tauri.ts                             # Kontrak tipe TypeScript & wrapper invoke() Tauri
│       ├── stores/
│       │   ├── requests.ts                          # State utama workspace (tabs, collections, envs, history)
│       │   ├── settings.ts                          # State & persistensi AppSettings (localStorage)
│       │   └── toast.ts                             # State antrean notifikasi toast
│       └── utils/                                   # 18 modul utilitas murni (pure logic)
│           ├── asyncQueue.ts                        # Antrean FIFO async untuk serialisasi bridge send_request
│           ├── caretPosition.ts                     # Pengukur koordinat piksel caret textarea (mirror)
│           ├── collectionExport.ts                  # Serializer ekspor Postman v2.1 & TireqX JSON (multi-level folders)
│           ├── collectionImport.ts                  # Parser impor Postman v2.0/v2.1 & TireqX JSON (multi-level folders)
│           ├── curl.ts                              # Generator perintah cURL & resolved URL request
│           ├── curlImport.ts                        # Parser perintah cURL (URL bar paste & Import modal)
│           ├── environmentTransfer.ts               # Serializer & parser Import/Export Environment (Postman & TireqX)
│           ├── file.ts                              # Konversi File ↔ Base64 & formatter ukuran file
│           ├── json.ts                              # Parser JSON aman, Beautify, & flattener collapsible
│           ├── mcpConfig.ts                         # Generator konfigurasi JSON MCP Client (Live Bridge & Direct)
│           ├── preRequestScript.ts                  # Runtime Pre-request Script (tq / pm) & snippets
│           ├── response.ts                          # Parser Set-Cookie & kalkulasi ukuran body/headers
│           ├── responseSearch.ts                    # Mesin pencarian Response Viewer (Ctrl+F), segment highlight, & auto-expand JSON
│           ├── scriptHints.ts                       # Mesin JS IntelliSense (pre-request/test) & cek sintaks
│           ├── sessionState.ts                      # Serialisasi & pemulihan tab terakhir workspace (localStorage)
│           ├── testScript.ts                        # Runner Test Script (tq.test, tq.expect, tq.response)
│           ├── url.ts                               # Sinkronisasi dua arah string URL ↔ Query Params
│           └── variables.ts                         # Deteksi trigger {{ & penyisipan autocomplete env
└── src-tauri/
    ├── app-icon.png                                 # Master app icon 1024×1024 squircle sumber `tauri icon`
    ├── Cargo.toml                                   # Dependensi Rust (tauri, reqwest, rusqlite, serde, base64)
    ├── build.rs                                     # Script build Tauri (`tauri_build::build()`)
    ├── tauri.conf.json                              # Konfigurasi window (Linux/Win), bundle, & identifier Tauri
    ├── tauri.macos.conf.json                        # Override khusus macOS (titleBarStyle: Overlay, tanpa Private API)
    ├── capabilities/
    │   └── default.json                             # Deklarasi permission/capability Tauri v2
    ├── linux/
    │   └── tireqx.desktop.hbs                       # Template .desktop Linux (.deb/.rpm) dengan StartupWMClass=tireqx
    └── src/
        ├── main.rs                                  # Entrypoint CLI `tireqx mcp` (stdio) & desktop app `tireqx_lib::run()`
        ├── lib.rs                                   # Setup shared DbState & CryptoState, control bridge, & Tauri commands
        ├── app_window.rs                            # Penghubung control channel ke Tauri window & AppAdapter (shared DB)
        ├── control.rs                               # Saluran kontrol TCP loopback 127.0.0.1 + token 0600 + catch_unwind
        ├── mcp.rs                                   # Protokol MCP (`rmcp`, stdio), schema, policy, & redaksi output
        ├── window_state.rs                          # Persistensi & pemulihan ukuran/posisi/maximize window lintas OS
        ├── core/                                    # Mesin inti TireqX (0% Tauri UI, 0% MCP)
        │   ├── mod.rs                               # Deklarasi & re-export modul inti
        │   ├── models.rs                            # Struct Serde (camelCase) kontrak domain & IPC
        │   ├── db.rs                                # Inisialisasi SQLite (WAL, busy_timeout 5s), migrasi, & begin_immediate
        │   ├── crypto.rs                            # Enkripsi AES-256-GCM (ring) & izin file 0700/0600
        │   ├── cookies.rs                           # Cookie Jar terenkripsi AES-256-GCM & parser RFC 6265 Set-Cookie
        │   └── workspace.rs                         # Single source of truth CRUD & transaksi atomik collections/folders/requests/envs
        ├── adapter/
        │   ├── mod.rs                               # Trait generik TireqxAdapter & tipe AppWindow/SendOutcome (0% MCP)
        │   ├── direct.rs                            # DirectAdapter: akses lokal SQLite via TireqX Core (app tutup)
        │   ├── app.rs                               # AppAdapter: pakai shared DbState + AppWindow (di dalam desktop app)
        │   └── bridge.rs                            # BridgeAdapter: relai command lintas proses via control::Bridge
        └── commands/
            ├── mod.rs                               # Deklarasi submodul command `http` dan `storage`
            ├── http.rs                              # Command `send_http_request` (reqwest, Cookie Jar, timing, history)
            └── storage.rs                           # Thin Tauri IPC wrapper memanggil `core::workspace` & `core::cookies`
    └── tests/
        ├── control_tests.rs                         # Integration tests saluran kontrol loopback, token 0600, & bridge
        ├── cookies_tests.rs                         # Unit & integration tests Cookie Jar (Set-Cookie, matching, enkripsi)
        ├── core_tests.rs                            # Integration tests busy_timeout, TireqX Core, AppAdapter, & MockAdapter
        ├── crypto_tests.rs                          # Integration tests enkripsi AES-256-GCM & anti-tamper
        ├── db_tests.rs                              # Integration tests init kosong, migrasi kolom & enkripsi
        ├── http_tests.rs                            # Integration tests validasi URL, redaksi history, & header
        ├── mcp_tests.rs                             # Integration tests MCP redaksi, append-only, & protokol JSON-RPC stdio
        ├── storage_tests.rs                         # Integration tests CRUD storage.rs & enkripsi auth/env at-rest
        └── window_state_tests.rs                    # Unit & integration tests persistensi & sanitasi bounds window-state
```

---

## 2. Inventaris Lengkap Setiap File

### A. Konfigurasi Proyek & Dokumentasi

| File | Peran & Tanggung Jawab |
| --- | --- |
| `package.json` | Mendefinisikan dependensi SvelteKit, Svelte 5, Tailwind CSS v4, Tauri API, serta skrip `dev`, `build`, `check`, dan `tauri`. |
| `svelte.config.js` | Mengonfigurasi `@sveltejs/adapter-static` dengan fallback SPA untuk bundel desktop Tauri. |
| `vite.config.js` | Mengonfigurasi plugin SvelteKit, `@tailwindcss/vite`, dan port dev server (`1420`) yang terhubung ke Tauri. |
| `tsconfig.json` | Pengaturan compiler TypeScript yang mewarisi konfigurasi SvelteKit (`.svelte-kit/tsconfig.json`). |
| `LICENSE` | Teks resmi **MIT License** untuk proyek open-source TireqX (juga dibundel ke `/usr/share/licenses/tireqx/LICENSE` pada paket Arch). |
| `README.md` | Pengenalan proyek di root repositori dengan tautan cepat ke folder `docs/`. |
| `desain.md` | Dokumen catatan referensi desain antarmuka dan tata letak awal aplikasi. |
| `docs/README.md` | Halaman indeks utama dokumentasi dan ringkasan fitur TireqX. |
| `docs/scope.md` | Batasan skop aplikasi, daftar fitur tersedia, roadmap lanjutan, dan out-of-scope. |
| `docs/compatibility.md` | Matriks dukungan OS/runtime, protokol HTTP, pemetaan Postman v2.1, kompatibilitas `tq.*` vs `pm.*`, dan migrasi SQLite. |
| `docs/getting-started.md` | Panduan prasyarat, instalasi, menjalankan dev mode, build produksi, dan lokasi database lokal. |
| `docs/usage.md` | Panduan pengguna lengkap untuk Request Builder, Collections, Environments, Response Inspector, Settings, dan Shortcuts. |
| `docs/scripting.md` | Referensi API scripting `tq` (dan alias `pm`) untuk Pre-request Script serta Tests beserta contoh kode. |
| `docs/architecture.md` | Dokumen ini — struktur direktori, inventaris seluruh file, alur IPC, skema database, dan konvensi kode. |
| `packaging/arch/PKGBUILD` | Resep `makepkg` untuk membangun paket native Arch Linux (`.pkg.tar.zst`) beserta binary, `.desktop`, dan ikon `hicolor`. |
| `packaging/arch/tireqx.desktop` | File desktop entry Arch Linux dengan `StartupWMClass=tireqx` agar logo TireqX cocok di taskbar KDE/GNOME Wayland. |
| `scripts/bump-version.sh` | Script sinkronisasi (`version:bump`) & validasi (`version:check`) versi across `package.json`, `tauri.conf.json`, `Cargo.toml`, dan `PKGBUILD`. |
| `scripts/checksums.sh` | Script Bash generator `SHA256SUMS.txt` lintas Linux/macOS untuk seluruh installer rilis (`.deb`, `.rpm`, `.AppImage`, `.pkg.tar.zst`, `.dmg`, `.exe`, `.msi`). |
| `.github/workflows/release.yml` | Pipeline GitHub Actions otomatis untuk build multi-OS (Linux, Arch Linux, macOS, Windows), generate `SHA256SUMS.txt`, dan upload Draft GitHub Release saat push tag `v*`. |
| `.agents/skills/tireqx-testing/SKILL.md` | Skill workspace standar pengujian (folder `tests/` & `src-tauri/tests/`, coverage per fungsi, JSDoc/Rustdoc) untuk menjaga konsistensi kontributor. |
| `bunfig.toml` | Mengonfigurasi preload plugin `tests/setup/svelte-plugin.ts` agar `bun test` dapat langsung merender komponen `.svelte`. |
| `tests/components/*.test.ts` | Suite unit test komponen Svelte menggunakan `render()` dari `svelte/server` (contoh awal: `MethodBadge.test.ts`). |
| `tests/*.test.ts` | Suite unit test TypeScript (`bun:test`) untuk seluruh utilitas murni frontend (`url`, `variables`, `preRequestScript`, `testScript`, `scriptHints`, `json`, `response`, `curl`). |

### B. Entrypoint & Styling (`src/`)

| File | Peran & Tanggung Jawab |
| --- | --- |
| `src/app.d.ts` | Deklarasi tipe TypeScript untuk konstanta global compile-time (`__APP_VERSION__`) yang disuntikkan Vite dari `package.json`. |
| `src/app.html` | Kerangka dokumen HTML dasar yang memuat font (`Inter`, `JetBrains Mono`, `Sora`) dan mount target SvelteKit. |
| `src/app.css` | Definisi token warna/font pada `@theme`, variabel dark mode (`data-theme` & `prefers-color-scheme`), utilitas method HTTP, serta kelas komponen reusable pada `@layer components` (`.btn-*`, `.input-box`, `.config-card`, `.setting-row`, `.code-editor-*`, `.dropdown-*`, `.modal-*`, `.toast-*`, `.tab-*`, `.kv-*`, `.json-*`). |
| `src/routes/+error.svelte` | Halaman fallback error boundary SvelteKit jika terjadi crash rendering, menyediakan detail error, tombol **Reload App**, dan **Copy Details**. |
| `src/routes/+layout.ts` | Menetapkan `ssr = false` agar aplikasi berjalan sebagai client-side SPA di dalam WebView Tauri. |
| `src/routes/+layout.svelte` | Layout root minimal yang mengimpor `../app.css` dan merender `<slot />`. |
| `src/routes/+page.svelte` | Shell utama aplikasi: inisialisasi settings & workspace SQLite saat mount, menangani keyboard shortcut global (`Ctrl/Cmd+S`, `Ctrl/Cmd+K`), menggabungkan `Sidebar`, `RequestTabs`, perpindahan tampilan antara `SettingsView`, `EnvironmentEditor`, atau editor Request (`UrlBar`, `ConfigArea`, `ResponseArea`), serta merender `SaveRequestModal` dan `ToastContainer`. |

### C. Komponen UI Generik (`src/lib/components/ui/`)

Komponen di folder ini bersifat murni presentasi/interaksi generik tanpa ketergantungan pada store domain.

| File | Peran & Tanggung Jawab |
| --- | --- |
| `Dropdown.svelte` | Popover dropdown reusable dengan slot `trigger`, posisi `left`/`right`, dan penutupan otomatis saat klik di luar atau tekan `Esc`. |
| `EmptyState.svelte` | Tampilan placeholder kosong yang konsisten (ikon + pesan) untuk panel atau tab tanpa data. |
| `ErrorState.svelte` | Komponen tampilan status error generik dengan ikon dan detail pesan. |
| `Icon.svelte` | Kumpulan ikon SVG inline ringan (Lucide-style) berbasis nama (`search`, `folder`, `send`, `play`, `code`, `save`, `trash`, `settings`, dll.). |
| `IconButton.svelte` | Tombol ikon standar dengan 3 varian (`ghost`, `outline`, `primary`), dukungan tooltip `title` dan `aria-label`. |
| `JsCodeEditor.svelte` | Editor kode JavaScript reusable dengan line-number gutter tersinkronisasi, indentasi `Tab` 2 spasi, serta popup IntelliSense mengikuti posisi kursor (`Ctrl+Space`, navigasi panah, `Tab`/`Enter`) untuk mode `'pre-request'` maupun `'test'`. |
| `JsonViewer.svelte` | Viewer JSON interaktif dengan nomor baris, syntax highlighting token, tombol lipat/buka (*fold/unfold*) per object/array, metode `expandAll()` / `collapseAll()`, serta dukungan ukuran font & line wrap. |
| `Logo.svelte` | Komponen logo & identitas visual TireqX. |
| `MethodBadge.svelte` | Badge metode HTTP berwarna (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`/`DEL`, `HEAD`, `OPTIONS`) dengan opsi lebar tetap (`fixedWidth`) agar perataan daftar rapi. |
| `Modal.svelte` | Dialog modal reusable dengan backdrop blur, header + tombol tutup, slot konten utama, slot `footer`, dan penutupan via `Esc`. |
| `PanelHeader.svelte` | Header seragam untuk setiap panel sidebar dengan judul dan slot `actions`. |
| `ResizeHandle.svelte` | Pegangan drag horizontal (`x`) atau vertikal (`y`) untuk mengubah ukuran panel secara interaktif. |
| `SearchInput.svelte` | Input pencarian dengan ikon kaca pembesar, tombol clear, badge shortcut opsional (mis. `⌘K`), dan metode `focus()`. |
| `TabBar.svelte` | Strip tab horizontal dengan badge per tab, scroll mouse-wheel horizontal, tombol panah overflow kiri/kanan otomatis (`ResizeObserver`), dan slot `actions`. |
| `TitleBar.svelte` | Custom frameless titlebar tipis (`36px`) dengan logo TireqX, judul konteks aktif (area drag penuh + double-click maximize), dan tombol minimize/maximize/close. |
| `ToastContainer.svelte` | Kontainer stack notifikasi toast di pojok kanan bawah untuk varian `success`, `error`, dan `info`. |
| `VariableInput.svelte` | Input teks khusus yang mendukung deteksi `{{` dan menampilkan popup autocomplete variabel environment aktif tepat di bawah posisi caret. |

### D. Komponen Fitur (`src/lib/components/features/`)

| Domain | File | Peran & Tanggung Jawab |
| --- | --- | --- |
| **Collections** | `collections/CollectionsPanel.svelte` | Panel daftar collection & request: pencarian cepat (`Ctrl/Cmd+K`), modal tambah collection, expand/collapse all, inline rename, duplicate, hapus dengan modal konfirmasi, menu konteks (klik kanan & titik tiga), serta pemicu Import/Export. |
| **Collections** | `collections/ExportCollectionModal.svelte` | Modal ekspor collection ke format **Postman v2.1** atau **TireqX JSON** dengan preview kode, tombol **Copy JSON**, dan **Save to Downloads** + notifikasi toast. |
| **Collections** | `collections/ImportCollectionModal.svelte` | Modal impor collection melalui upload file `.json` atau **Paste JSON** dengan deteksi format otomatis dan preview jumlah request sebelum impor. |
| **Environments** | `environments/EnvironmentsPanel.svelte` | Panel daftar environment di sidebar: modal tambah environment, aktivasi cepat (radio indicator), pencarian, buka editor utama, dan hapus environment. |
| **Environments** | `environments/EnvironmentEditor.svelte` | Editor penuh environment di halaman utama: ubah nama environment, toggle **Set Active**, pencarian variabel, tabel tambah/edit/toggle/hapus variabel, dan hapus environment. |
| **History** | `history/HistoryPanel.svelte` | Panel riwayat eksekusi HTTP dari SQLite: pencarian history, status badge & durasi, klik untuk membuka ulang snapshot ke tab request, serta tombol Clear History. |
| **Request** | `request/RequestTabs.svelte` | Bar tab atas workspace (request tabs dengan unsaved indicator, tab editor environment/settings, tombol `+`), dropdown pemilih Environment aktif, serta menu titik tiga **Workspace & Tab Options** (`New Tab`, `Duplicate Active Tab`, `Close Other/Saved/All Tabs`, `Manage Environments`, `App Settings`). |
| **Request** | `request/UrlBar.svelte` | Pemilih HTTP method dropdown, input URL dengan autocomplete `{{variable}}` (`VariableInput`), dan tombol **Send** (`Enter` untuk kirim). |
| **Request** | `request/ConfigArea.svelte` | Area konfigurasi request dengan 7 tab (`Params`, `Headers`, `Body`, `Authorization`, `Pre-request Script`, `Tests`, `Settings`), tombol **Save**, serta menu titik tiga **Request Options** (`Save As...`, `Copy as cURL`, `Copy Resolved URL`, `Clear Response`, `Reset Request`, `Delete from Collection`). |
| **Request** | `request/KeyValueTable.svelte` | Tabel key-value interaktif reusable untuk `Params`, `Headers`, dan `x-www-form-urlencoded` dengan checkbox aktif, input `VariableInput`, deskripsi, dan tombol hapus baris. |
| **Request** | `request/FormDataTable.svelte` | Tabel `multipart/form-data` yang mendukung pergantian tipe field `Text` ↔ `File`, pemilih file lokal (Base64), dan pratinjau nama/ukuran file. |
| **Request** | `request/BodyEditor.svelte` | Pemilih tipe body (`none`, `JSON`, `form-data`, `x-www-form-urlencoded`, `raw`, `binary`), validasi & **Beautify** JSON, dropdown MIME `raw`, dan upload file `binary`. |
| **Request** | `request/AuthEditor.svelte` | Konfigurasi autentikasi `No Auth`, `Bearer Token`, `Basic Auth`, dan `API Key` (`Header`/`Query`) dengan toggle show/hide rahasia dan dukungan `{{variable}}`. |
| **Request** | `request/PreRequestEditor.svelte` | Tab **Pre-request Script** menggunakan `JsCodeEditor` (mode `'pre-request'`), dropdown snippet `tq.*`, validasi sintaks real-time, tombol **Run Script**, dan panel **Script Output**. |
| **Request** | `request/TestsEditor.svelte` | Tab **Tests** (post-response) menggunakan `JsCodeEditor` (mode `'test'`), dropdown snippet `tq.test`/`tq.expect`, validasi sintaks, tombol **Run Tests**, dan ringkasan **Test Output**. |
| **Request** | `request/RequestSettingsEditor.svelte` | Tab **Settings** per-request untuk override `Request Timeout`, `SSL Verification`, `Follow Redirects`, `Max Redirects`, `User-Agent`, dan `Save to History` dengan opsi *Inherit* dari global App Settings dan tombol **Reset to Defaults**. |
| **Request** | `request/SaveRequestModal.svelte` | Modal **Save Request** / **Save Request As** untuk memberi nama request, memilih collection tujuan, atau membuat collection baru saat menyimpan. |
| **Response** | `response/ResponseArea.svelte` | Panel inspeksi response: status/durasi/ukuran, copy body, tab **Response** (`Pretty` JSON viewer / `Raw`), **Headers**, **Cookies** (`Set-Cookie`), **Timeline** (TTFB vs Download & rincian ukuran), dan **Test Results** (daftar `PASS`/`FAIL` + console output). |
| **Settings** | `settings/SettingsPanel.svelte` | Navigasi kategori pengaturan di sidebar drawer (`General`, `Request & HTTP`, `Shortcuts`, `Data & Storage`). |
| **Settings** | `settings/SettingsView.svelte` | Halaman pengaturan global di area utama: tema, default format/font/wrap response, default HTTP client (`timeout`, `SSL`, `redirects`, `User-Agent`, `history`), tabel shortcut, statistik SQLite, dan Clear History. |
| **Sidebar** | `sidebar/Sidebar.svelte` | Navigation rail kiri (`52px`, tombol New Request, switcher panel, toggle tema & collapse drawer) + drawer resizable (`200px`–`480px`) yang memuat `CollectionsPanel`, `HistoryPanel`, `EnvironmentsPanel`, atau `SettingsPanel`. |

### E. Services & Stores (`src/lib/services/`, `src/lib/stores/`)

| File | Peran & Tanggung Jawab |
| --- | --- |
| `src/lib/services/tauri.ts` | Kontrak tipe TypeScript (`RequestItem`, `RequestSettings`, `AuthConfig`, `HttpRequestPayload`, `HttpResponsePayload`, `EnvironmentItem`, `HistoryItem`, `StorageInfo`, dll.), deteksi runtime `isTauri()`, dan seluruh wrapper `invoke()` ke backend Rust. |
| `src/lib/stores/settings.ts` | Store `appSettings`, `settingsOpen`, dan `activeSettingsSection`, normalisasi rentang nilai, penerapan atribut tema `data-theme`, dan persistensi ke `localStorage`. |
| `src/lib/stores/requests.ts` | Store sentral workspace: manajemen multi-tab (`requestTabs`, `activeTab`), CRUD collections/requests/environments/history, sinkronisasi URL ↔ Params, eksekusi alur penuh `sendActiveRequest()` (Pre-request Script → resolve `{{var}}` → merge `RequestSettings` + `appSettings` → HTTP IPC → Test Script), serta aksi `Run Script`, `Run Tests`, `Save As`, dan manajemen tab. |
| `src/lib/stores/toast.ts` | Store ringan `toasts` dengan helper `showToast()` dan `dismissToast()` untuk notifikasi sementara otomatis. |

### F. Utilitas (`src/lib/utils/`)

| File | Peran & Tanggung Jawab |
| --- | --- |
| `asyncQueue.ts` | Antrean FIFO async (`createSerialQueue`) untuk menserialisasi eksekusi `send_request` dari MCP bridge agar panggilan paralel tidak memicu race condition pada `activeTab`. |
| `caretPosition.ts` | Mengukur koordinat piksel viewport (`top`, `left`, `lineHeight`) pada posisi caret `<textarea>` menggunakan elemen mirror tersembunyi untuk menempatkan popup IntelliSense secara akurat. |
| `collectionExport.ts` | Mengonversi `CollectionWithRequests` menjadi JSON format **Postman Collection v2.1** (termasuk auth, body, `event: prerequest`, dan `event: test`) atau **TireqX JSON**, serta sanitasi nama file ekspor. |
| `collectionImport.ts` | Mem-parsing dan menormalisasi JSON impor dari **Postman v2.0/v2.1** (termasuk perataan folder bersarang & ekstraksi script `prerequest`/`test`) maupun **TireqX JSON** (termasuk `testScript` dan `settings`). |
| `curl.ts` | Menyediakan `buildResolvedRequestUrl()` dan `generateCurlCommand()` untuk menyalin URL final ter-resolve serta perintah `curl` lengkap (header, auth, body, flag `-k`/`-L`). |
| `file.ts` | Helper pembacaan `File` browser/WebView menjadi Base64 (`fileToBase64`) dan pemformat ukuran file (`formatFileSize`). |
| `json.ts` | Parser JSON aman (`parseJsonSafe`), formatter 2 spasi (`formatJsonString`), dan flattener pohon JSON (`flattenJsonLines`) untuk tampilan collapsible di `JsonViewer`. |
| `preRequestScript.ts` | Sandbox eksekusi Pre-request Script (`AsyncFunction`) dengan objek API **`tq`** dan alias Postman **`pm`** (`env`, `vars`, `request.headers`, `request.params`), penangkap `console`, dan daftar `PRE_REQUEST_SNIPPETS`. |
| `response.ts` | Pemformat ukuran byte (`formatBytes`), perhitungan ukuran body + headers (`getResponseSizeSummary`), dan parser header `Set-Cookie` (`parseCookiesFromHeaders`). |
| `scriptHints.ts` | Mesin IntelliSense JavaScript ringan (`getScriptHints`, `applyScriptHint`, `validateJsSyntax`) untuk mode `'pre-request'` dan `'test'` (dot-completion `tq.*`/`pm.*`/`tq.response.*`/`tq.expect(...).*`, key environment aktif, nama header umum, global JS, dan variabel lokal). |
| `testScript.ts` | Runner post-response Test Script (`executeTestScript`) dengan `tq.test`, assertion bergaya Chai `tq.expect` (`.to`, `.be`, `.have`, `.not`, `.deep`, `equal`, `eql`, `include`, `property`, `above`, `below`, dll.), inspektor `tq.response`, mutator `tq.env`, dan daftar `TEST_SNIPPETS`. |
| `url.ts` | Sinkronisasi dua arah antara string URL dan tabel Query Parameters (`stripQueryFromUrl`, `buildUrlWithParams`, `syncParamsFromUrl`). |
| `variables.ts` | Deteksi pola trigger `{{query` sebelum kursor (`detectVariableTrigger`), penyaringan variabel aktif, dan penyisipan token `{{key}}` (`applyVariableSuggestion`). |

### G. Backend Rust & Tauri (`src-tauri/`)

| File | Peran & Tanggung Jawab |
| --- | --- |
| `src-tauri/app-icon.png` | Master app icon 1024×1024 (rounded squircle dari `static/tireqx.png`) untuk menghasilkan seluruh bundel ikon `.png`, `.ico`, dan `.icns` melalui `bun x tauri icon`. |
| `src-tauri/Cargo.toml` | Manifest crate Rust `tireqx`: `tauri 2`, `reqwest 0.12` (`rustls-tls`, `gzip`, `brotli`, `deflate`, `multipart`, `http2`), `rusqlite 0.32` (`bundled`), `ring 0.17`, `rmcp 3.17`, `tokio 1`, `dirs 6`, `serde`, `serde_json`, `base64`. |
| `src-tauri/build.rs` | Script build standar Tauri untuk menghasilkan metadata konteks aplikasi saat kompilasi. |
| `src-tauri/tauri.conf.json` | Konfigurasi aplikasi desktop Tauri (Linux & Windows): nama produk, identifier, window frameless transparan, bundle metadata, dan ikon. |
| `src-tauri/tauri.macos.conf.json` | Override konfigurasi otomatis khusus macOS (`decorations: true`, `transparent: false`, `titleBarStyle: "Overlay"`, `hiddenTitle: true`) tanpa membutuhkan `macOSPrivateApi`. |
| `src-tauri/capabilities/default.json` | Deklarasi kapabilitas dan izin runtime Tauri v2 untuk window utama. |
| `src-tauri/linux/tireqx.desktop.hbs` | Template Handlebars `.desktop` untuk paket `.deb` & `.rpm` agar `StartupWMClass=tireqx` cocok dengan `app_id` Wayland (KDE/GNOME). |
| `src-tauri/src/main.rs` | Titik masuk executable: menjalankan `tireqx_lib::mcp::run()` saat argumen pertama adalah `mcp`, atau meluncurkan aplikasi desktop `tireqx_lib::run()`. |
| `src-tauri/src/lib.rs` | Menginisialisasi `SecretCipher` (`Arc`) & SQLite (`Arc<Mutex<Connection>>`) pada `app_data_dir`, migrasi enkripsi data lama, mendaftarkan `CryptoState`, `DbState`, `PendingSends`, memulai saluran kontrol `--control <port>` bila diminta, dan mengekspos seluruh 16 Tauri invoke commands ke frontend. |
| `src-tauri/src/app_window.rs` | Menghubungkan control channel desktop app ke `TauriWindow`, command `complete_bridge_send`, dan `AppAdapter` yang berbagi satu `DbState` & `CryptoState` dengan UI. |
| `src-tauri/src/control.rs` | Transport kontrol TCP loopback `127.0.0.1` dengan token 256-bit per port (`0600`), verifikasi SHA-256, batas 4 MB / 16 koneksi, `catch_unwind`, dan klien `Bridge`. |
| `src-tauri/src/core/` | **TireqX Core (0% Tauri UI, 0% MCP):** Mesin inti aplikasi mencakup `models.rs` (kontrak data), `db.rs` (SQLite WAL + `busy_timeout = 5000` + migrasi + `begin_immediate`), `crypto.rs` (AES-256-GCM & izin `0700`/`0600`), `cookies.rs` (Cookie Jar RFC 6265 terenkripsi), dan `workspace.rs` (CRUD & transaksi atomik collections, nested folders, requests, environments). |
| `src-tauri/src/adapter/` | **Adapter Layer (0% dependensi MCP):** Trait generik `TireqxAdapter` (`mod.rs`) untuk klien eksternal (MCP, CLI, plugin IDE, test) beserta 3 implementasi: `DirectAdapter` (`direct.rs`), `AppAdapter` (`app.rs`), dan `BridgeAdapter` (`bridge.rs`). |
| `src-tauri/src/mcp.rs` | **MCP Protocol Handler:** Server MCP berbasis `rmcp` (stdio), schema tool, *guardrail* `--no-write` & larangan kredensial literal, serta redaksi output JSON & non-JSON (`redact_response_json`, `redact_response_text`). |
| `src-tauri/src/window_state.rs` | Persistensi dan pemulihan aman ukuran, posisi, dan status maximize window utama lintas OS dengan validasi batas monitor aktif. |
| `src-tauri/src/commands/mod.rs` | Modul penghubung yang mengekspor submodule `http` dan `storage`. |
| `src-tauri/src/commands/http.rs` | Implementasi `send_http_request`: validasi URL & hostname, konfigurasi `reqwest::Client` (SSL, timeout, redirects, User-Agent), auto-attach & auto-save Cookie Jar, penerapan Auth/Headers/Body, pengukuran TTFB & Download, format error akar masalah, dan pencatatan history ke SQLite. |
| `src-tauri/src/commands/storage.rs` | Thin Tauri IPC command wrapper ke `core::workspace` & `core::cookies` (CRUD collections, nested folders, requests, environments, cookies, history), `save_export_file` (ke folder `Downloads`), dan `get_storage_info`. |
| `src-tauri/tests/control_tests.rs` | Suite pengujian Rust untuk `--control`, autentikasi token `0600`, penolakan request tanpa token, dan alur bridge. |
| `src-tauri/tests/core_tests.rs` | Suite pengujian Rust untuk `PRAGMA busy_timeout`, `core::create_environment_unique`, `AppAdapter` (shared DB lock release & conditional `DataChanged`), serta decoupling MCP melalui `MockAdapter`. |
| `src-tauri/tests/crypto_tests.rs` | Suite pengujian Rust untuk enkripsi/dekripsi AES-256-GCM, keunikan nonce, kompatibilitas plaintext lama, dan penolakan ciphertext yang dimodifikasi. |
| `src-tauri/tests/db_tests.rs` | Suite pengujian Rust untuk inisialisasi database kosong, pemisahan dev/prod DB, migrasi skema kolom otomatis, dan upgrade enkripsi rahasia lama. |
| `src-tauri/tests/http_tests.rs` | Suite pengujian Rust untuk validasi URL (`parse_and_validate_url`), redaksi rahasia history (`sanitize_payload_for_history`), dan helper header. |
| `src-tauri/tests/mcp_tests.rs` | Suite pengujian Rust untuk redaksi URL/JSON/teks non-JSON, penolakan kredensial literal, mode `--no-write`, append-only, dan protokol JSON-RPC `tireqx mcp` via stdio. |

---

## 3. Alur Data & IPC Tauri

```text
Svelte Component (UrlBar / ConfigArea / TestsEditor / RequestSettingsEditor)
   │
   ▼
Svelte Store (src/lib/stores/requests.ts + settings.ts)
   │  1. Jalankan Pre-request Script (preRequestScript.ts → tq / pm)
   │  2. Substitusi {{variable}} dari Active Environment + variabel lokal
   │  3. Gabungkan per-request RequestSettings di atas global appSettings
   ▼
Tauri IPC Wrapper (src/lib/services/tauri.ts → invoke())
   │
   ▼
Rust Command (src-tauri/src/commands/http.rs | storage.rs)
   │  - Validasi URL & eksekusi HTTP via reqwest (TTFB + Download timing)
   │  - Persistensi data & history via rusqlite (WAL mode, foreign_keys ON)
   ▼
HttpResponsePayload kembali ke requests.ts
   │  4. Jalankan Post-response Test Script (testScript.ts → tq.test / tq.expect)
   │  5. Terapkan perubahan tq.env.set/unset ke Active Environment & SQLite
   ▼
UI Reaktif (ResponseArea: Response / Headers / Cookies / Timeline / Test Results)
```

### Daftar Tauri Commands Terdaftar (`src-tauri/src/lib.rs`)
- **MCP Bridge:** `complete_bridge_send`
- **HTTP:** `send_http_request`
- **Collections & Requests:** `get_collections`, `create_collection`, `rename_collection`, `delete_collection`, `save_request`, `rename_request`, `delete_request`
- **Environments:** `get_environments`, `save_environment`, `set_active_environment`, `delete_environment`
- **History:** `get_history`, `clear_history`
- **Utilities:** `save_export_file`, `get_storage_info`

### Alur 3 Lapis Adapter & Isolasi Proses

Akses eksternal ke TireqX (saat ini **MCP Server**, dan ke depannya **CLI Runner**, **ekstensi IDE**, serta **otomasi**) dipisahkan menjadi **3 lapisan** (*Ports & Adapters*) agar aturan domain, transaksi, dan enkripsi tetap berada di satu pintu (*single source of truth*), sekaligus menjaga proses desktop terisolasi dari proses eksternal.

```text
╔═════════════════════════════════════════╗                    ╔═════════════════════════════════════════╗
║  PROSES 1: Klien Eksternal (`tireqx mcp`)║   TCP 127.0.0.1    ║  PROSES 2: Desktop App (`tireqx`)       ║
║                                         ║  (Batas Proses OS) ║                                         ║
║  [ AI Agent / CLI / IDE Plugin ]        ║                    ║  [ Svelte UI ]     [ Control Listener ] ║
║           │ stdio / CLI                 ║                    ║        │                    │ (thread   ║
║           ▼                             ║                    ║        │                    │  terpisah ║
║  ┌───────────────────────────────────┐  ║                    ║        │                    │  + catch_ ║
║  │ 1. Protocol Layer (`src/mcp.rs`)  │  ║                    ║        │                    │   unwind) ║
║  │    Protokol rmcp, schema, policy  │  ║                    ║        │                    ▼           ║
║  │    append-only & redaksi output   │  ║                    ║        │        ┌─────────────────────┐ ║
║  └─────────────────┬─────────────────┘  ║                    ║        │        │ AppAdapter          │ ║
║                    ▼                    ║                    ║        │        │ (shared DbState +   │ ║
║  ┌───────────────────────────────────┐  ║                    ║        │        │  AppWindow)         │ ║
║  │ 2. Adapter Layer (`src/adapter/`) │  ║                    ║        │        └──────────┬──────────┘ ║
║  │    • BridgeAdapter (--bridge) ────╫──╫───────────────────►║        │                   │            ║
║  │    • DirectAdapter (direct)       │  ║                    ║        ▼                   ▼            ║
║  └─────────────────┬─────────────────┘  ║                    ║  ┌───────────────────────────────────┐  ║
║                    │ (saat app tutup)   ║                    ║  │ 3. TireqX Core (`src/core/`)      │  ║
║                    ▼                    ║                    ║  │    Transaksi atomik IMMEDIATE,    │  ║
║       [ TireqX Core -> SQLite ]         ║                    ║  │    validasi duplikat, & AES-GCM   │  ║
║                                         ║                    ║  └─────────────────┬─────────────────┘  ║
║                                         ║                    ║                    ▼                    ║
║                                         ║                    ║        [ SQLite (`busy_timeout`) ]      ║
╚═════════════════════════════════════════╝                    ╚═════════════════════════════════════════╝
```

- **Lapisan 1 — Protocol Layer (`src-tauri/src/mcp.rs`):** Menangani protokol luar (`rmcp` stdio), definisi schema tool, *guardrail* `--no-write` & larangan kredensial literal, serta redaksi output JSON & non-JSON. Tidak mengimpor `rusqlite` atau `SecretCipher` secara langsung.
- **Lapisan 2 — Adapter Layer (`src-tauri/src/adapter/`, 0% dependensi MCP):** Trait generik `TireqxAdapter` yang dapat dipakai ulang oleh MCP, CLI, plugin IDE, maupun test dengan 3 implementasi:
  - `DirectAdapter` (`direct.rs`): mengakses `TireqX Core` langsung ke SQLite lokal (saat aplikasi desktop tutup).
  - `BridgeAdapter` (`bridge.rs`): meneruskan command lintas proses ke desktop app via saluran kontrol loopback `127.0.0.1:<port>` ber-token `0600`.
  - `AppAdapter` (`app.rs`): berjalan di dalam proses desktop app, berbagi satu `DbState` (`Arc<Mutex<Connection>>`) & `CryptoState` (`Arc<SecretCipher>`) dengan UI, melepas lock DB sebelum `window.send()`, dan hanya mengirim `AppEvent::DataChanged` saat terjadi mutasi nyata.
- **Lapisan 3 — TireqX Core (`src-tauri/src/core/mod.rs`, 0% dependensi MCP):** Logika domain tunggal dengan transaksi atomik `IMMEDIATE`, `PRAGMA busy_timeout = 5000`, validasi duplikat, dan prefix ID terisolasi proses (`env-<tag><pid>`, `req-mcp<pid>`).
- **Isolasi Kegagalan:** Karena proses klien seperti `tireqx mcp` berjalan di proses OS terpisah, crash/error pada proses tersebut tidak menjatuhkan desktop app. Di sisi app, worker thread `control.rs` membungkus eksekusi dengan `std::panic::catch_unwind`, dan panggilan `send_request` paralel di frontend diserialisasi lewat `createSerialQueue()` (`src/lib/utils/asyncQueue.ts`).

Untuk panduan penggunaan MCP, konfigurasi client, dan daftar tool, lihat [docs/mcp.md](./mcp.md).

---

## 4. Skema Database SQLite (`tireqx.db`)

Dikelola di `src-tauri/src/db.rs` dengan `PRAGMA foreign_keys = ON` dan `PRAGMA journal_mode = WAL`:

| Tabel | Kolom Utama | Keterangan |
| --- | --- | --- |
| `collections` | `id`, `name`, `sort_order`, `created_at` | Folder koleksi utama. |
| `requests` | `id`, `collection_id` (FK cascade), `name`, `method`, `url`, `params_json`, `headers_json`, `body_type`, `body_content`, `body_config_json`, `auth_json` *(terenkripsi `enc:v1:`)*, `pre_request_script`, `test_script`, `settings_json`, `sort_order`, `updated_at` | Request tersimpan. Kolom tambahan dimigrasi otomatis di `migrate_schema()` dan `auth_json` dienkripsi AES-256-GCM saat disimpan. |
| `environments` | `id`, `name`, `variables_json` *(terenkripsi `enc:v1:`)*, `is_active`, `updated_at` | Konfigurasi environment dan array variabel JSON terenkripsi AES-256-GCM. |
| `history` | `id`, `method`, `url`, `status`, `status_text`, `duration_ms`, `size_bytes`, `request_json`, `response_json`, `created_at` | Riwayat eksekusi HTTP (header & token autentikasi sensitif di-redact ke `[REDACTED]` dan payload Base64 > 2MB dibersihkan sebelum masuk history). |

---

## 5. Konvensi Kode, Dependensi Store, & Styling

1. **Pemisahan Komponen:**
   - Simpan komponen generik tanpa ketergantungan store/domain di `src/lib/components/ui/`.
   - Simpan komponen berbasis fitur di `src/lib/components/features/<domain>/`.
2. **Arah Dependensi Store (Bebas Siklus / Acyclic):**
   - `tauri.ts` ← `settings.ts` ← `requests.ts`
   - `settings.ts` dan `toast.ts` tidak boleh mengimpor dari `requests.ts`.
3. **Styling Terpusat (`src/app.css`):**
   - Hindari pengulangan string utilitas Tailwind panjang; ekstrak pola umum ke `@layer components` (`.btn-chip`, `.input-box`, `.config-card`, `.setting-row`, `.code-editor-*`, `.dropdown-*`, `.kv-table-wrap`, `.segmented-group`, `.toggle-switch`, `.modal-card`, dll.).
   - Gunakan CSS variables pada `@theme` dan override di `:root[data-theme="dark"]` serta `@media (prefers-color-scheme: dark)` agar light/dark mode konsisten.
4. **Svelte 5 Module Exports:**
   - Saat mengekspor `interface` atau `type` dari file `.svelte`, gunakan `<script module lang="ts">`.
5. **Standar Dokumentasi Fungsi:**
   - Setiap fungsi TypeScript/JavaScript harus dilengkapi JSDoc:
     ```ts
     /**
      * Deskripsi singkat fungsi.
      * @param {string} name - Deskripsi parameter.
      * @returns {string} Deskripsi nilai kembalian.
      */
     ```
   - Setiap fungsi Rust harus dilengkapi doc comment `///`.
