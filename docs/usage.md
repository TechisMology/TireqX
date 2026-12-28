# Panduan Penggunaan TireqX

Panduan langkah demi langkah untuk memanfaatkan seluruh fitur di dalam TireqX.

---

## 1. Mengirim HTTP Request & Import cURL

1. **Pilih HTTP Method** melalui dropdown di sisi kiri URL bar (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `HEAD`, `OPTIONS`).
2. **Masukkan URL** di kolom URL bar (misal `https://jsonplaceholder.typicode.com/users` atau `localhost:3000/api/health`).
   - Jika protokol tidak ditulis, TireqX otomatis menggunakan `http://`.
3. Tekan tombol **Send** atau tekan **`Enter`** saat kursor berada di URL bar.
4. Untuk membuka tab request baru, klik tombol **`+`** di bar tab atas atau tekan **`Ctrl+N`** / **`Cmd+N`**. Untuk membuat cepat **HTTP Request**, **Collection**, **Environment**, atau **Import** (Collection/cURL/Environment), klik tombol **`+`** ungu (**Quick Create**) di sidebar rail kiri.
5. Posisi/ukuran window dan tab terakhir yang terbuka akan otomatis dipulihkan saat aplikasi dibuka kembali.

### Import cURL Instan
Anda dapat mengimpor perintah `curl` (dari DevTools browser, dokumentasi API, atau terminal) dengan dua cara:
- **Paste langsung ke URL Bar:** Tempel perintah yang diawali `curl ...` ke dalam kolom URL — TireqX otomatis mem-parsing method, URL, query params, headers, auth (`-u`, `Authorization: Bearer ...`), body (`-d`, `--data-raw`, `--data-urlencode`, `-F`, `-G`), dan opsi seperti `-k` (`verifySsl: false`) atau `-L` (`followRedirects: true`) ke tab aktif.
- **Lewat Modal Import:** Klik tombol **Import** di toolbar bawah panel **Collections** → pilih tab **Paste cURL** → tinjau *cURL Preview* → klik **Open in New Tab**.

### Menyimpan & Aksi Request (`Ctrl+S` / `Cmd+S`)
- Tekan **`Ctrl+S`** (atau **`Cmd+S`** di macOS) atau klik tombol **Save** di bar konfigurasi.
- Jika request masih baru (*Untitled*), akan muncul modal **Save Request** untuk memberi nama, memilih **Collection** tujuan (atau membuat collection baru), serta memilih **Folder** tujuan (opsional, mendukung nested folder).
- Jika request sudah tersimpan di collection, `Ctrl+S` langsung memperbarui data tanpa membuka modal.
- Klik ikon **`...`** di sebelah tombol **Save** untuk aksi request tambahan: **Save As...**, **Copy as cURL**, **Copy Resolved URL**, **Clear Response**, **Reset Request**, dan **Delete from Collection**.
- Klik ikon **`...`** di sebelah dropdown **Environment** (pojok kanan atas) untuk aksi manajemen tab & workspace: **New Request Tab**, **Duplicate Active Tab**, **Close Other Tabs**, **Close Saved Tabs**, **Close All Tabs**, **Manage Environments**, dan **App Settings**.

---

## 2. Mengonfigurasi Request & Cookie Jar

### Params (Query Parameters)
- Tambah, edit, centang/hapus centang, atau hapus parameter pada tab **Params**.
- Perubahan pada **Params** dan **URL Bar** tersinkronisasi **dua arah** secara otomatis: menambah parameter di tabel langsung memperbarui query string di URL, begitu juga sebaliknya.

### Headers
- Tambah pasangan `KEY` dan `VALUE` pada tab **Headers**.
- Header eksplisit di tab ini memiliki prioritas tertinggi (akan menimpa header otomatis dari **Authorization**, **Body**, **Cookie Jar**, maupun **Default User-Agent**).

### Body
Pilih tipe payload sesuai kebutuhan API:
- **`none`**: Tanpa request body.
- **`JSON`**: Editor monospace dengan deteksi syntax error otomatis dan tombol **Beautify** (format 2 spasi). Mengirim `Content-Type: application/json` secara otomatis.
- **`form-data`**: Mendukung field bertipe **`Text`** dan **`File`** (`multipart/form-data` dengan boundary otomatis).
- **`x-www-form-urlencoded`**: Tabel key-value yang di-encode sebagai form URL.
- **`raw`**: Teks mentah dengan pilihan MIME (`text/plain`, `application/xml`, `text/html`, `application/javascript`).
- **`binary`**: Upload file biner langsung sebagai request body.

### Authorization
Pilih skema autentikasi pada tab **Authorization**:
- **`No Auth`**: Tanpa header/param auth tambahan.
- **`Bearer Token`**: Mengirim `Authorization: Bearer <token>`.
- **`Basic Auth`**: Meng-encode `username:password` ke Base64 dan mengirim `Authorization: Basic <base64>`.
- **`API Key`**: Menyisipkan pasangan `Key` dan `Value` ke **Header** atau **Query Params**.

> Semua kolom token, password, dan API key mendukung toggle visibilitas (ikon mata) serta placeholder `{{variable}}`.

### Cookie Jar Otomatis & Manage Cookies
- Saat server mengembalikan header `Set-Cookie`, TireqX otomatis menyimpannya secara terenkripsi (AES-256-GCM) sesuai aturan domain, path, `Secure`, `HttpOnly`, dan `Expires`/`Max-Age`.
- Pada request berikutnya ke domain/path yang cocok, cookie yang masih berlaku otomatis dilampirkan di header `Cookie` (kecuali Anda menulis header `Cookie` manual di tab **Headers**).
- Klik tombol **Cookies** di kanan bar konfigurasi request untuk membuka modal **Manage Cookies**:
  - Lihat daftar domain & seluruh cookie yang tersimpan.
  - **Add Domain** / **Add Cookie** untuk menambahkan atau mengedit cookie secara manual.
  - Hapus satu cookie atau bersihkan semua cookie untuk domain tertentu / seluruh Cookie Jar.

### Pre-request Script & Tests
- **Pre-request Script:** Jalankan kode JavaScript sebelum request dikirim (misal generate timestamp, UUID, signature, atau mengisi variabel environment).
- **Tests:** Jalankan assertion otomatis (`tq.test`, `tq.expect`, `tq.response`) setelah response diterima atau uji ulang lewat tombol **Run Tests**.
- Kedua editor mendukung autocomplete JavaScript bawaan (**`Ctrl + Space`**). Lihat referensi lengkap di [Panduan Scripting (`tq` & `pm`)](./scripting.md).

### Settings (Per-request Overrides)
Tab **Settings** di dalam konfigurasi request memungkinkan override **Request Timeout**, **SSL Certificate Verification**, **Follow Redirects**, **Max Redirects**, **User-Agent**, dan **Save to History** khusus untuk request tersebut tanpa mengubah pengaturan global (default-nya *Inherit* dari App Settings).

---

## 3. Mengelola Collections & Nested Folders (CRUD, Import & Export)

Buka ikon folder (**Collections**) di sidebar kiri:
- **Membuat Collection:** Klik ikon **`+`** di header Collections untuk membuka modal **New Collection**.
- **Nested Folders (Multi-Level):**
  - Klik **`...`** (atau klik kanan) pada sebuah Collection → pilih **New Folder** untuk membuat folder di dalamnya.
  - Klik **`...`** (atau klik kanan) pada sebuah Folder → pilih **New Subfolder** untuk membuat subfolder bertingkat, **New Request** untuk membuat request langsung di dalam folder tersebut, **Rename**, atau **Delete Folder**.
- **Pencarian Cepat:** Tekan **`Ctrl+K`** / **`Cmd+K`** kapan saja untuk membuka panel Collections dan langsung memfokuskan kolom pencarian (mencari nama collection, folder, request, method, dan URL — folder induk dari hasil pencarian otomatis dibuka).
- **Menu Aksi Collection** (`...` atau klik kanan):
  - **New Request**, **New Folder**, **Rename** (inline), **Export**, dan **Delete Collection**.
- **Export Collection:** Pilih format **TireqX JSON** (default) atau **Postman v2.1** — struktur nested folder dipertahankan penuh pada kedua format. Tersedia tombol **Copy JSON** dan **Save to Downloads**.
- **Menu Aksi Request** (`...` atau klik kanan): **Rename**, **Duplicate**, dan **Delete Request**.
- **Import Collection / cURL:** Klik ikon **Import** di toolbar bawah panel Collections, pilih tab **JSON File**, **Paste JSON** (otomatis mendeteksi TireqX JSON & Postman v2.1 beserta nested folders), atau **Paste cURL**, tinjau *Preview*, lalu klik **Import** / **Open in New Tab**.

---

## 4. Environments, Global Variables, & Secret Variables

### Mengelola Environments
1. Buka ikon kubus (**Environments**) di sidebar kiri.
2. Klik **`+`** di header untuk membuat environment baru (misal `Local`, `Staging`, `Production`), lalu klik **Create**.
3. Di editor halaman utama:
   - Klik nama environment di header untuk mengganti namanya.
   - Tambah variabel di baris kosong bagian bawah atau klik **+ Add Variable**.
   - Gunakan tombol kolom **TYPE** untuk mengganti tipe variabel antara **`Default`** dan **`Secret`**:
     - Variabel bertipe **`Secret`** nilainya otomatis tersamar (`••••••`) di editor maupun dropdown autocomplete `{{...}}`, dan dilengkapi tombol ikon mata per baris untuk melihat/menyembunyikan sementara.
   - Klik **Set Active** (atau tombol bulat di sidebar, atau dropdown Environment pojok kanan atas) untuk memilih environment aktif.

### Global Variables
- **Global Variables** adalah variabel yang **selalu aktif di semua request**, termasuk saat statusnya *No Environment*.
- Jika ada nama variabel yang sama di Globals dan Active Environment, urutan prioritasnya: **Globals < Active Environment < Script Local** (`tq.vars.set`).
- Cara membuka editor **Global Variables**:
  - Klik dropdown **Environment** di pojok kanan atas → pilih **Global Variables**, **atau**
  - Klik ikon **Globe** di header panel **Environments** (sebelah tombol `+`).

### Import & Export Environments
- **Export:** Klik tombol **Export** di header editor Environment/Globals, atau klik **`...` → Export** pada item di sidebar Environments:
  - Format default adalah **TireqX JSON** (`*.tireqx_environment.json`) dan tersedia juga **Postman Env** (`*.postman_environment.json`).
  - Jika ada variabel bertipe **Secret**, toggle **Include secret values** secara default **nonaktif** (nilai rahasia dikosongkan otomatis agar file aman dibagikan sebagai template). Aktifkan hanya jika ingin menyertakan nilai asli.
- **Import:** Klik tombol **Import Environment** di toolbar bawah panel **Environments**:
  - Mendukung **JSON File** maupun **Paste JSON** untuk format **TireqX Environment JSON** dan **Postman Environment / Globals JSON** (tanda `type: "secret"` dari Postman otomatis dipertahankan).
  - Pilih tujuan impor: **New Environment** (dengan opsi langsung set aktif) atau **Merge into Globals**.

### Autocomplete Variabel `{{...}}`
- Ketik **`{{`** di kolom **URL**, **Params**, **Headers**, **Body**, atau **Authorization** untuk memunculkan popup suggestion berisi variabel dari **Active Environment** dan **Globals** (berlabel `Global`).
- Gunakan **`↑` / `↓`** lalu **`Enter`** atau **`Tab`** untuk menyisipkan `{{namaVariabel}}`.
- Jika saat menekan **Send** masih ada `{{variable}}` di URL yang belum terdefinisi, TireqX langsung memberi pesan error sebelum mengirim request.

---

## 5. Response Inspector & Pencarian (`Ctrl+F`)

Panel bawah menampilkan hasil eksekusi request:
- **Status Bar Kanan Atas:** Menampilkan kode status HTTP (hijau `2xx`, amber `3xx`, merah `4xx/5xx`), total durasi (`ms`, hover untuk rincian TTFB & Download), total ukuran (`Body + Headers`), serta tombol **Copy Response**.
- **Tab Response:**
  - Mode **`Pretty`**: Untuk JSON valid, tampil dengan *syntax highlighting*, nomor baris, tombol fold/unfold pada setiap object `{...}` dan array `[...]`, serta tombol/shortcut **Expand All (`Ctrl/Cmd+Shift+]`)** dan **Collapse All (`Ctrl/Cmd+Shift+[`)**.
  - Mode **`Raw`**: Menampilkan isi mentah tanpa pemformatan.
  - **Pencarian Kata Kunci (`Ctrl/Cmd+F`):**
    - Tekan **`Ctrl+F`** / **`Cmd+F`** (atau klik ikon kaca pembesar di toolbar response) untuk membuka bar pencarian.
    - Mendukung mode *case-sensitive* (**`Aa`**), penghitung hasil (`aktif / total`), highlight kata kunci di **Pretty JSON** maupun **Raw**, serta navigasi **Next (`Enter`)** / **Prev (`Shift+Enter`)**.
    - Jika hasil yang dituju berada di dalam blok JSON yang sedang dilipat, blok tersebut otomatis terbuka dan di-scroll ke tengah tampilan.
  - Tombol **Wrap** untuk mengaktifkan/menonaktifkan *line wrapping*.
- **Tab Headers:** Menampilkan seluruh response headers beserta badge jumlahnya.
- **Tab Cookies:** Otomatis mem-parsing seluruh header `Set-Cookie` ke dalam tabel (`Name`, `Value`, `Domain`, `Path`, `Expires`, dan badge `HttpOnly`/`Secure`/`SameSite`).
- **Tab Timeline:** Menampilkan grafik batang waktu **Server Wait (TTFB)** vs **Content Download**, `Final URL`, serta rincian `Body Size`, `Headers Size`, dan `Total Response Size`.
- **Tab Test Results:** Menampilkan ringkasan `passed/failed`, status `PASS`/`FAIL` tiap assertion, detail pesan kegagalan, durasi eksekusi, serta console output dari tab **Tests**.

---

## 6. Mengatur Aplikasi & MCP Server (Settings)

Klik ikon gerigi (**Settings**) di sidebar kiri untuk membuka kategori pengaturan di halaman utama:
- **General:** Tema (`System` / `Light` / `Dark`), format default response (`Pretty` / `Raw`), default *Wrap Response Lines*, dan ukuran font response viewer (`12px`–`15px`).
- **Request & HTTP:** Request Timeout (`ms` / `No Limit`), SSL Certificate Verification, Follow Redirects & Max Redirects, Default User-Agent, serta Save Request History & History Fetch Limit.
- **MCP Server:** Mengaktifkan/menonaktifkan **Live Bridge** (localhost `127.0.0.1` dengan token khusus pemilik file), mengubah **Control Port** (default `9878`), mengatur izin **Allow Write & Send**, serta menyalin konfigurasi JSON siap pakai (**Live Bridge** atau **Direct**) untuk Claude Desktop / Cursor. Lihat detail lengkap di [Integrasi MCP Server](./mcp.md).
- **Shortcuts:** Referensi lengkap seluruh tombol pintas keyboard.
- **Data & Storage:** Statistik data lokal, lokasi & ukuran penyimpanan lokal, tombol **Clear History**, dan **Reset Defaults**.

---

## 7. Daftar Keyboard Shortcuts

| Shortcut | Aksi | Konteks |
| --- | --- | --- |
| `Ctrl + N` / `⌘ + N` | Buka tab HTTP request baru | Global |
| `Ctrl + S` / `⌘ + S` | Simpan request, environment, atau globals aktif | Global |
| `Ctrl + K` / `⌘ + K` | Fokus pencarian Collections | Global |
| `Ctrl + F` / `⌘ + F` | Cari kata kunci di dalam Response Body | Response Viewer |
| `Enter` / `Shift + Enter` | Lompat ke hasil pencarian berikutnya / sebelumnya | Response Search |
| `Ctrl + Shift + ]` / `⌘ + Shift + ]` | Expand all blok JSON | Response Viewer |
| `Ctrl + Shift + [` / `⌘ + Shift + [` | Collapse all blok JSON | Response Viewer |
| `Enter` | Kirim request aktif | URL Bar |
| `Ctrl + Space` | Buka JavaScript IntelliSense suggestions | Pre-request & Tests |
| `Tab` | Sisipkan 2 spasi indentasi / pilih suggestion | Pre-request & Tests |
| `{{` | Buka autocomplete variabel environment & globals | Input Request |
| `↑` / `↓` + `Enter` / `Tab` | Navigasi & pilih suggestion variabel | Autocomplete |
| `Esc` | Tutup modal, menu konteks, bar pencarian, atau bersihkan pencarian | Global |
