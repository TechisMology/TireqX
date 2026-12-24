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
│       └── release.yml                              # CI/CD build multi-OS (Linux/Arch/macOS/Win) + SHA256SUMS
├── docs/                                            # Dokumentasi proyek
│   ├── README.md                                    # Indeks utama & ringkasan fitur TireqX
│   ├── scope.md                                     # Skop fitur tersedia, roadmap, & out-of-scope
│   ├── compatibility.md                             # Dukungan OS, HTTP, Postman v2.1, & tq/pm
│   ├── getting-started.md                           # Panduan instalasi, dev, build, & lokasi DB
│   ├── usage.md                                     # Panduan penggunaan lengkap seluruh fitur UI
│   ├── scripting.md                                 # Referensi API scripting tq & pm (Pre-request & Tests)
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
│   │   └── MethodBadge.test.ts                      # Contoh unit test komponen Svelte (`svelte/server`)
│   ├── json_response_curl.test.ts                   # Test json.ts, response.ts, dan curl.ts
│   ├── scripts.test.ts                              # Test preRequestScript, testScript, & scriptHints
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
│       │       │   ├── CollectionsPanel.svelte      # Sidebar tree collections, CRUD, & pencarian Ctrl+K
│       │       │   ├── ExportCollectionModal.svelte # Modal ekspor Postman v2.1 / TireqX JSON
│       │       │   └── ImportCollectionModal.svelte # Modal impor file/paste JSON + preview
│       │       ├── environments/
│       │       │   ├── EnvironmentEditor.svelte     # Editor variabel environment di area utama
│       │       │   └── EnvironmentsPanel.svelte     # Sidebar daftar environment & aktivasi cepat
│       │       ├── history/
│       │       │   └── HistoryPanel.svelte          # Sidebar riwayat eksekusi HTTP dari SQLite
│       │       ├── request/
│       │       │   ├── AuthEditor.svelte            # Editor Authorization (Bearer, Basic, API Key)
│       │       │   ├── BodyEditor.svelte            # Editor Body (JSON, form-data, urlencoded, raw, binary)
│       │       │   ├── ConfigArea.svelte            # Panel 7 tab konfigurasi request + Save & menu aksi
│       │       │   ├── FormDataTable.svelte         # Tabel multipart form-data (Text & File Base64)
│       │       │   ├── KeyValueTable.svelte         # Tabel key-value Params, Headers, & urlencoded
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
│       └── utils/                                   # 12 modul utilitas murni (pure logic)
│           ├── caretPosition.ts                     # Pengukur koordinat piksel caret textarea (mirror)
│           ├── collectionExport.ts                  # Serializer ekspor Postman v2.1 & TireqX JSON
│           ├── collectionImport.ts                  # Parser impor Postman v2.0/v2.1 & TireqX JSON
│           ├── curl.ts                              # Generator perintah cURL & resolved URL request
│           ├── file.ts                              # Konversi File ↔ Base64 & formatter ukuran file
│           ├── json.ts                              # Parser JSON aman, Beautify, & flattener collapsible
│           ├── preRequestScript.ts                  # Runtime Pre-request Script (tq / pm) & snippets
│           ├── response.ts                          # Parser Set-Cookie & kalkulasi ukuran body/headers
│           ├── scriptHints.ts                       # Mesin JS IntelliSense (pre-request/test) & cek sintaks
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
        ├── main.rs                                  # Binary entrypoint desktop memanggil `tireqx_lib::run()`
        ├── lib.rs                                   # Setup DbState & CryptoState, lalu registrasi commands
        ├── crypto.rs                                # Enkripsi AES-256-GCM (ring) & izin file 0700/0600
        ├── models.rs                                # Struct Serde (camelCase) kontrak IPC frontend ↔ Rust
        ├── db.rs                                    # Inisialisasi SQLite, migrasi kolom & enkripsi (tanpa seed dummy)
        ├── commands/
        │   ├── mod.rs                               # Deklarasi submodul command `http` dan `storage`
        │   ├── http.rs                              # Command `send_http_request` (reqwest, timing, history)
        │   └── storage.rs                           # Command CRUD SQLite, export file, & info storage
    └── tests/
        ├── crypto_tests.rs                          # Integration tests enkripsi AES-256-GCM & anti-tamper
        ├── db_tests.rs                              # Integration tests init kosong, migrasi kolom & enkripsi
        └── http_tests.rs                            # Integration tests validasi URL, redaksi history, & header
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
| `src-tauri/Cargo.toml` | Manifest crate Rust `tireqx`: `tauri 2`, `reqwest 0.12` (`rustls-tls`, `gzip`, `brotli`, `deflate`, `multipart`, `http2`), `rusqlite 0.32` (`bundled`), `serde`, `serde_json`, `base64`. |
| `src-tauri/build.rs` | Script build standar Tauri untuk menghasilkan metadata konteks aplikasi saat kompilasi. |
| `src-tauri/tauri.conf.json` | Konfigurasi aplikasi desktop Tauri (Linux & Windows): nama produk, identifier, window frameless transparan, bundle metadata, dan ikon. |
| `src-tauri/tauri.macos.conf.json` | Override konfigurasi otomatis khusus macOS (`decorations: true`, `transparent: false`, `titleBarStyle: "Overlay"`, `hiddenTitle: true`) tanpa membutuhkan `macOSPrivateApi`. |
| `src-tauri/capabilities/default.json` | Deklarasi kapabilitas dan izin runtime Tauri v2 untuk window utama. |
| `src-tauri/linux/tireqx.desktop.hbs` | Template Handlebars `.desktop` untuk paket `.deb` & `.rpm` agar `StartupWMClass=tireqx` cocok dengan `app_id` Wayland (KDE/GNOME). |
| `src-tauri/src/main.rs` | Titik masuk executable desktop (`fn main()`) yang memanggil `tireqx_lib::run()`. |
| `src-tauri/src/lib.rs` | Menginisialisasi `SecretCipher` (AES-256-GCM) & SQLite pada `app_data_dir`, migrasi enkripsi data lama, mendaftarkan `CryptoState` & `DbState`, serta mengekspos seluruh 15 Tauri invoke commands ke frontend. |
| `src-tauri/src/crypto.rs` | Manajemen kunci 256-bit lokal (`.tireqx.key` dengan izin `0600`), enkripsi/dekripsi autentikasi AES-256-GCM (`ring`, format `enc:v1:<base64>`) untuk kolom rahasia SQLite, dan helper pembatasan izin file Unix (`0700`/`0600`). |
| `src-tauri/src/models.rs` | Definisi seluruh struct Serde (`#[serde(rename_all = "camelCase")]`) untuk kontrak IPC: `KeyValueRow`, `FormDataRow`, `BinaryFilePayload`, `AuthConfig`, `BodyConfig`, `RequestSettings`, `RequestItem`, `CollectionWithRequests`, `EnvironmentVar`, `EnvironmentItem`, `HttpRequestPayload`, `HttpHeader`, `ResponseTiming`, `HttpResponsePayload`, `HistoryItem`, dan `StorageInfo`. |
| `src-tauri/src/db.rs` | Inisialisasi `tireqx.db` (`WAL`, `foreign_keys = ON`, izin `0700`/`0600`), migrasi kolom & enkripsi otomatis (`migrate_schema`, `encrypt_legacy_plaintext_secrets`), generator ID/timestamp (`next_id`, `now_ms`), serta unit test SQLite (dimulai kosong tanpa seed dummy). |
| `src-tauri/src/commands/mod.rs` | Modul penghubung yang mengekspor submodule `http` dan `storage`. |
| `src-tauri/src/commands/http.rs` | Implementasi `send_http_request`: validasi URL & hostname, konfigurasi `reqwest::Client` (SSL, timeout, redirects, User-Agent), penerapan Auth/Headers/Body (JSON, raw, urlencoded, multipart, binary), pengukuran waktu TTFB & Download, format error akar masalah, dan pencatatan history ke SQLite. |
| `src-tauri/src/commands/storage.rs` | Implementasi seluruh command CRUD SQLite (`get_collections`, `create_collection`, `rename_collection`, `delete_collection`, `save_request`, `rename_request`, `delete_request`, `get_environments`, `save_environment`, `set_active_environment`, `delete_environment`, `get_history`, `clear_history`), `save_export_file` (ke folder `Downloads`), dan `get_storage_info`. |
| `src-tauri/tests/crypto_tests.rs` | Suite pengujian Rust untuk enkripsi/dekripsi AES-256-GCM, keunikan nonce, kompatibilitas plaintext lama, dan penolakan ciphertext yang dimodifikasi. |
| `src-tauri/tests/db_tests.rs` | Suite pengujian Rust untuk inisialisasi database kosong, migrasi skema kolom otomatis, dan upgrade enkripsi rahasia lama. |
| `src-tauri/tests/http_tests.rs` | Suite pengujian Rust untuk validasi URL (`parse_and_validate_url`), redaksi rahasia history (`sanitize_payload_for_history`), dan helper header. |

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
- **HTTP:** `send_http_request`
- **Collections & Requests:** `get_collections`, `create_collection`, `rename_collection`, `delete_collection`, `save_request`, `rename_request`, `delete_request`
- **Environments:** `get_environments`, `save_environment`, `set_active_environment`, `delete_environment`
- **History:** `get_history`, `clear_history`
- **Utilities:** `save_export_file`, `get_storage_info`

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
