# Panduan Scripting: Pre-request & Tests (`tq` & Kompatibilitas `pm`)

TireqX mendukung dua fase JavaScript scripting pada setiap request:
1. **Pre-request Script:** dieksekusi tepat sebelum substitusi `{{variable}}` dan pengiriman HTTP request.
2. **Tests (Post-response Script):** dieksekusi otomatis setelah HTTP response diterima untuk melakukan assertion (`tq.test`, `tq.expect`, `tq.response`) dan mengekstrak data ke environment.

TireqX menggunakan **`tq`** sebagai objek API utama, dan menyediakan **`pm`** sebagai alias penuh untuk menjaga kompatibilitas dengan script dari Postman.

---

## 1. Alur Eksekusi

Ketika Anda menekan **Send**:
1. Jika tab **Pre-request Script** berisi kode, TireqX menjalankan script tersebut (`async/await` didukung).
2. Perubahan pada `tq.env.set(...)` / `unset(...)` langsung disimpan ke environment yang sedang aktif (dan ke SQLite).
3. Variabel sementara dari `tq.vars.set(...)` digabungkan dengan variabel environment aktif untuk request ini.
4. Perubahan pada `tq.request.url`, `tq.request.headers`, dan `tq.request.params` diterapkan pada payload request.
5. TireqX melakukan substitusi `{{variable}}` pada URL, Params, Headers, Body, dan Auth, lalu mengirim request via Rust `reqwest`.
6. Jika script menghasilkan error, request HTTP dibatalkan dan pesan error ditampilkan di **Script Output** serta panel **Response**.

Anda juga dapat menguji script tanpa mengirim HTTP request dengan mengklik tombol **Run Script**.

### IntelliSense & Validasi Sintaks
Editor Pre-request Script dilengkapi autocomplete bawaan (*built-in IntelliSense*) yang mengikuti posisi kursor:
- Ketik `tq.` / `pm.` / `console.` / `crypto.` / `JSON.` / `Date.` / `Math.` untuk melihat daftar method, tipe signature, dan deskripsinya.
- Ketik `tq.env.get("` atau `tq.env.set("` untuk menampilkan suggestion nama variabel dari **active environment**.
- Ketik `tq.request.headers.upsert({ key: "` untuk suggestion nama HTTP header umum.
- Tekan **`Ctrl + Space`** kapan saja untuk membuka daftar hint secara manual, lalu pilih dengan **`↑` / `↓`** dan **`Tab` / `Enter`**.
- Validasi sintaks JavaScript berjalan otomatis secara real-time di toolbar editor sebelum script dijalankan.

---

## 2. Referensi API `tq`

> Seluruh API di bawah ini dapat diakses melalui `tq.*` maupun alias Postman `pm.*`.

### Environment Variables (`tq.env` / `pm.environment`)
Memodifikasi variabel pada **active environment** (bersifat persisten ke SQLite jika ada environment yang aktif).

| Method | Keterangan |
| --- | --- |
| `tq.env.get(key)` | Mengambil nilai variabel (mengembalikan `string \| undefined`). |
| `tq.env.set(key, value)` | Menambah atau memperbarui nilai variabel (dikonversi ke `string`). |
| `tq.env.unset(key)` | Menghapus variabel dari environment aktif. |
| `tq.env.has(key)` | Mengembalikan `true` jika variabel ada. |
| `tq.env.toObject()` | Mengembalikan salinan seluruh variabel aktif sebagai objek key-value. |

### Temporary Request Variables (`tq.vars` / `pm.variables`)
Variabel sementara yang hanya berlaku selama satu kali eksekusi request berjalan (tidak mengubah environment tersimpan).

| Method | Keterangan |
| --- | --- |
| `tq.vars.get(key)` | Membaca variabel lokal (fallback ke `tq.env` jika tidak ada di lokal). |
| `tq.vars.set(key, value)` | Menetapkan variabel sementara untuk substitusi `{{key}}`. |
| `tq.vars.unset(key)` | Menghapus variabel sementara. |
| `tq.vars.toObject()` | Mengembalikan gabungan variabel environment + lokal. |

### Request Mutator (`tq.request` / `pm.request`)
Membaca atau memodifikasi request yang akan dikirim.

| Properti / Method | Keterangan |
| --- | --- |
| `tq.request.method` | Method HTTP aktif (`"GET"`, `"POST"`, dst.). |
| `tq.request.url` | URL dasar request (dapat dibaca dan diubah). |
| `tq.request.headers.get(key)` | Mengambil nilai header (*case-insensitive*). |
| `tq.request.headers.has(key)` | Mengecek keberadaan header aktif (*case-insensitive*). |
| `tq.request.headers.add({ key, value })` | Menambahkan header baru (bisa juga `add(key, value)`). |
| `tq.request.headers.upsert({ key, value })` | Memperbarui header jika sudah ada, atau menambahkannya jika belum ada. |
| `tq.request.headers.remove(key)` | Menghapus header berdasarkan nama (*case-insensitive*). |
| `tq.request.params.get(key)` | Mengambil nilai query parameter aktif. |
| `tq.request.params.set(key, value)` | Menambah atau memperbarui query parameter. |
| `tq.request.params.remove(key)` | Menghapus query parameter. |

### Console Output (`console`)
Log yang ditulis di script akan ditangkap dan ditampilkan pada panel **Script Output** di bawah editor:

- `console.log(...args)` — teks normal
- `console.warn(...args)` — teks peringatan (amber)
- `console.error(...args)` — teks error (merah)

---

## 3. Contoh Penggunaan

### A. Menambahkan Timestamp & Request ID Otomatis
```js
const timestamp = String(Date.now());
tq.env.set("timestamp", timestamp);
tq.request.headers.upsert({ key: "X-Request-Id", value: crypto.randomUUID() });
tq.request.headers.upsert({ key: "X-Timestamp", value: timestamp });

console.log("Prepared headers with timestamp:", timestamp);
```

### B. Membuat Variabel Sementara untuk URL / Body
```js
const nonce = Math.random().toString(36).slice(2, 10);
tq.vars.set("nonce", nonce);
// Lalu gunakan {{nonce}} di URL, Params, Headers, atau Body JSON
```

### C. Membuat Signature HMAC-SHA256 (Async/Await + Web Crypto API)
```js
const secret = tq.env.get("apiSecret") ?? "";
const timestamp = String(Math.floor(Date.now() / 1000));
const payload = `${tq.request.method}:${timestamp}`;

const encoder = new TextEncoder();
const key = await crypto.subtle.importKey(
  "raw",
  encoder.encode(secret),
  { name: "HMAC", hash: "SHA-256" },
  false,
  ["sign"]
);

const sigBuffer = await crypto.subtle.sign("HMAC", key, encoder.encode(payload));
const signature = Array.from(new Uint8Array(sigBuffer))
  .map((b) => b.toString(16).padStart(2, "0"))
  .join("");

tq.request.headers.upsert({ key: "X-Timestamp", value: timestamp });
tq.request.headers.upsert({ key: "X-Signature", value: signature });
console.log("Generated HMAC signature:", signature);
```

### D. Script Hasil Import dari Postman (`pm.*`)
Script berikut tetap berjalan tanpa perlu dimodifikasi:
```js
pm.environment.set("requestTime", new Date().toISOString());
pm.request.headers.upsert({ key: "X-Client", value: "TireqX" });
```

---

## 4. Referensi API Tab Tests (Post-response)

Selain seluruh API `tq.env`, `tq.vars`, `tq.request` (read-only), dan `console`, tab **Tests** menambahkan API pengujian dan inspeksi response berikut (juga tersedia via `pm.*`):

### Test Runner & Assertions (`tq.test` & `tq.expect`)
- `tq.test(name, fn)` — mendaftarkan blok pengujian bernama (mendukung fungsi sinkron maupun `async`).
- `tq.expect(actual)` — assertion bergaya Chai:
  - Chain connectors: `.to`, `.be`, `.have`, `.at`, `.not`, `.deep`
  - Methods: `.equal(v)`, `.eql(v)`, `.include(v)`, `.property(name, val?)`, `.above(n)`, `.below(n)`, `.least(n)`, `.most(n)`, `.within(min, max)`, `.lengthOf(n)`, `.a(type)` / `.an(type)`, `.match(regex)`, `.oneOf(list)`
  - Property assertions: `.ok`, `.true`, `.false`, `.null`, `.undefined`, `.exist`, `.empty`

### Response Inspector (`tq.response` / `pm.response`)
| Properti / Method | Keterangan |
| --- | --- |
| `tq.response.code` | Status code HTTP (`number`, mis. `200`). |
| `tq.response.status` | Status text HTTP (mis. `"OK"`). |
| `tq.response.responseTime` | Total durasi response dalam milidetik (`ms`). |
| `tq.response.sizeBytes` | Ukuran body response dalam byte. |
| `tq.response.json()` | Parse body response sebagai JSON (di-cache per eksekusi). |
| `tq.response.text()` | Mengembalikan body response mentah sebagai `string`. |
| `tq.response.headers.get(key)` / `has(key)` / `all()` / `toObject()` | Membaca response headers (*case-insensitive*). |
| `tq.response.to.have.status(code)` | Memastikan status code atau status text cocok. |
| `tq.response.to.have.header(name, val?)` | Memastikan header response ada (dan opsional cocok nilainya). |
| `tq.response.to.have.jsonBody(key?)` | Memastikan body berupa JSON valid (dan opsional memiliki properti `key`). |
| `tq.response.to.be.ok` / `.success` / `.error` | Memastikan kategori status `2xx` atau `4xx/5xx`. |

### Contoh Test Script
```js
tq.test("Status code is 200", () => {
  tq.response.to.have.status(200);
});

tq.test("Response time is under 500ms", () => {
  tq.expect(tq.response.responseTime).to.be.below(500);
});

tq.test("Payload contains user list and save first id", () => {
  const data = tq.response.json();
  tq.expect(data).to.be.an("array");
  tq.expect(data[0]).to.have.property("id");
  tq.env.set("firstUserId", data[0].id);
});
```

Hasil seluruh assertion ditampilkan pada **Test Output** di bawah editor sekaligus pada tab **Test Results** di panel **Response**. Anda juga dapat mengklik **Run Tests** untuk menguji ulang script terhadap response terakhir tanpa mengirim ulang HTTP request.
