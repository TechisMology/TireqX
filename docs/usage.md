# Panduan Penggunaan TireqX

Panduan langkah demi langkah untuk memanfaatkan seluruh fitur di dalam TireqX.

---

## 1. Mengirim HTTP Request

1. **Pilih HTTP Method** melalui dropdown di sisi kiri URL bar (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `HEAD`, `OPTIONS`).
2. **Masukkan URL** di kolom URL bar (misal `https://jsonplaceholder.typicode.com/users` atau `localhost:3000/api/health`).
   - Jika protokol tidak ditulis, TireqX otomatis menggunakan `http://`.
3. Tekan tombol **Send** atau tekan **`Enter`** saat kursor berada di URL bar.
4. Untuk membuka tab baru, klik tombol **`+`** di bar tab atas atau tombol **`+`** utama di sidebar rail kiri.

### Menyimpan & Aksi Request (`Ctrl+S` / `Cmd+S`)
- Tekan **`Ctrl+S`** (atau **`Cmd+S`** di macOS) atau klik tombol **Save** di bar konfigurasi.
- Jika request masih baru (*Untitled*), akan muncul modal **Save Request** untuk memberi nama dan memilih Collection tujuan (atau langsung membuat collection baru).
- Jika request sudah tersimpan di collection, `Ctrl+S` langsung memperbarui data di SQLite tanpa membuka modal.
- Klik ikon **`...`** di sebelah tombol **Save** untuk aksi request tambahan: **Save As...**, **Copy as cURL**, **Copy Resolved URL**, **Clear Response**, **Reset Request**, dan **Delete from Collection**.
- Klik ikon **`...`** di sebelah dropdown **Environment** (pojok kanan atas) untuk aksi manajemen tab & workspace: **New Request Tab**, **Duplicate Active Tab**, **Close Other Tabs**, **Close Saved Tabs**, **Close All Tabs**, **Manage Environments**, dan **App Settings**.

---

## 2. Mengonfigurasi Request

### Params (Query Parameters)
- Tambah, edit, centang/hapus centang, atau hapus parameter pada tab **Params**.
- Perubahan pada **Params** dan **URL Bar** tersinkronisasi **dua arah** secara otomatis: menambah parameter di tabel langsung memperbarui query string di URL, begitu juga sebaliknya.

### Headers
- Tambah pasangan `KEY` dan `VALUE` pada tab **Headers**.
- Header eksplisit di tab ini memiliki prioritas tertinggi (akan menimpa header otomatis dari **Authorization**, **Body**, maupun **Default User-Agent**).

### Body
Pilih tipe payload sesuai kebutuhan API:
- **`none`**: Tanpa request body.
- **`JSON`**: Editor monospace dengan deteksi syntax error otomatis dan tombol **Beautify** (format 2 spasi). Mengirim `Content-Type: application/json` secara otomatis.
- **`form-data`**: Mendukung field bertipe **`Text`** dan **`File`** (`multipart/form-data` dengan boundary otomatis dari `reqwest`).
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

### Pre-request Script & Tests
- **Pre-request Script:** Jalankan kode JavaScript sebelum request dikirim (misal generate timestamp, UUID, signature, atau mengisi variabel environment).
- **Tests:** Jalankan assertion otomatis (`tq.test`, `tq.expect`, `tq.response`) setelah response diterima atau uji ulang lewat tombol **Run Tests**.
- Kedua editor mendukung autocomplete JavaScript bawaan (**`Ctrl + Space`**). Lihat referensi lengkap di [Panduan Scripting (`tq` & `pm`)](./scripting.md).

### Settings (Per-request Overrides)
Tab **Settings** di dalam konfigurasi request memungkinkan override **Request Timeout**, **SSL Certificate Verification**, **Follow Redirects**, **Max Redirects**, **User-Agent**, dan **Save to History** khusus untuk request tersebut tanpa mengubah pengaturan global (default-nya *Inherit* dari App Settings).

---

## 3. Mengelola Collections (CRUD, Import & Export)

Buka ikon folder (**Collections**) di sidebar kiri:
- **Membuat Collection:** Klik ikon **`+`** di header Collections untuk membuka modal **New Collection**.
- **Pencarian Cepat:** Tekan **`Ctrl+K`** / **`Cmd+K`** kapan saja untuk membuka panel Collections dan langsung memfokuskan kolom pencarian (mencari berdasarkan nama collection, nama request, method, dan URL).
- **Menu Aksi Collection** (arahkan kursor lalu klik **`...`** atau **klik kanan** pada folder):
  - **New Request:** Membuka tab baru yang langsung diarahkan ke collection tersebut.
  - **Rename:** Mengubah nama collection secara inline (`Enter` untuk simpan, `Esc` untuk batal).
  - **Export:** Membuka modal **Export Collection** dengan pilihan format **Postman v2.1** atau **TireqX JSON**, tombol **Copy JSON**, dan **Save to Downloads** (menutup modal otomatis + menampilkan notifikasi toast).
  - **Delete Collection:** Menghapus collection beserta seluruh request di dalamnya melalui modal konfirmasi.
- **Menu Aksi Request** (klik **`...`** atau **klik kanan** pada item request):
  - **Rename**, **Duplicate** (membuat salinan `(Copy)`), dan **Delete Request**.
- **Import Collection:** Klik ikon **Import** di toolbar bawah panel Collections, pilih file `.json` atau tempel JSON secara langsung (**Paste JSON**), tinjau *Import Preview*, lalu klik **Import**.

---

## 4. Menggunakan Environments & Variabel `{{...}}`

1. Buka ikon kubus (**Environments**) di sidebar kiri.
2. Klik **`+`** di header untuk membuka modal **New Environment**, masukkan nama (misal `Local`, `Staging`, `Production`), lalu klik **Create**.
3. Environment baru otomatis terbuka di **halaman utama** sebelah kanan. Anda juga bisa mengklik nama environment mana saja di sidebar untuk membuka editornya.
4. Di editor halaman utama:
   - Klik nama environment di header untuk mengganti namanya.
   - Tambah variabel di baris kosong bagian bawah atau klik **+ Add Variable**.
   - Centang/hapus centang kotak kiri untuk mengaktifkan/menonaktifkan variabel tertentu.
   - Klik **Set Active** (atau tombol bulat di sidebar, atau dropdown pojok kanan atas) untuk memilih environment aktif.
5. Gunakan variabel dengan mengetik **`{{`** pada kolom **URL**, **Params**, **Headers**, **Body**, atau **Authorization**:
   - Popup **autocomplete suggestion** otomatis muncul menampilkan daftar variabel aktif beserta nilainya.
   - Gunakan panah **`↑` / `↓`** lalu **`Enter`** atau **`Tab`** (atau klik mouse) untuk menyisipkan `{{namaVariabel}}`.
   - Jika saat menekan **Send** masih ada `{{variable}}` di URL yang belum terdefinisi di environment aktif, TireqX langsung memberi pesan error yang jelas sebelum mengirim request.

---

## 5. Membaca Response Inspector

Panel bawah menampilkan hasil eksekusi request:
- **Status Bar Kanan Atas:** Menampilkan kode status HTTP (hijau `2xx`, amber `3xx`, merah `4xx/5xx`), total durasi (`ms`, hover untuk rincian TTFB & Download), total ukuran (`Body + Headers`), serta tombol **Copy Response**.
- **Tab Response:**
  - Mode **`Pretty`**: Untuk JSON valid, tampil dengan *syntax highlighting*, nomor baris, tombol fold/unfold pada setiap object `{...}` dan array `[...]`, serta tombol **Expand All** dan **Collapse All**.
  - Mode **`Raw`**: Menampilkan isi mentah tanpa pemformatan.
  - Tombol **Wrap** untuk mengaktifkan/menonaktifkan *line wrapping*.
- **Tab Headers:** Menampilkan seluruh response headers beserta badge jumlahnya.
- **Tab Cookies:** Otomatis mem-parsing seluruh header `Set-Cookie` ke dalam tabel (`Name`, `Value`, `Domain`, `Path`, `Expires`, dan badge `HttpOnly`/`Secure`/`SameSite`).
- **Tab Timeline:** Menampilkan grafik batang waktu **Server Wait (TTFB)** vs **Content Download**, `Final URL`, serta rincian `Body Size`, `Headers Size`, dan `Total Response Size`.
- **Tab Test Results:** Menampilkan ringkasan `passed/failed`, status `PASS`/`FAIL` tiap assertion, detail pesan kegagalan, durasi eksekusi, serta console output dari tab **Tests**.

---

## 6. Mengatur Aplikasi (Settings)

Klik ikon gerigi (**Settings**) di sidebar kiri untuk membuka kategori pengaturan di halaman utama:
- **General:** Tema (`System` / `Light` / `Dark`), format default response (`Pretty` / `Raw`), default *Wrap Response Lines*, dan ukuran font response viewer (`12px`–`15px`).
- **Request & HTTP:** Request Timeout (`ms` / `No Limit`), SSL Certificate Verification, Follow Redirects & Max Redirects, Default User-Agent, serta Save Request History & History Fetch Limit.
- **Shortcuts:** Referensi tombol pintas keyboard.
- **Data & Storage:** Statistik data lokal, path & ukuran `tireqx.db`, tombol **Clear History**, dan **Reset Defaults**.

---

## 7. Daftar Keyboard Shortcuts

| Shortcut | Aksi | Konteks |
| --- | --- | --- |
| `Ctrl + S` / `⌘ + S` | Simpan request atau environment aktif | Global |
| `Ctrl + K` / `⌘ + K` | Fokus pencarian Collections | Global |
| `Enter` | Kirim request aktif | URL Bar |
| `{{` | Buka autocomplete variabel environment | Input Request |
| `↑` / `↓` + `Enter` / `Tab` | Navigasi & pilih suggestion variabel | Autocomplete |
| `Ctrl + Space` | Buka JavaScript IntelliSense suggestions | Pre-request & Tests |
| `Tab` | Sisipkan 2 spasi indentasi / pilih suggestion | Pre-request & Tests |
| `Esc` | Tutup modal, menu konteks, atau bersihkan pencarian | Global |
