# Praktikum Backend Development — Pertemuan 8

Dua microservice NestJS independen untuk studi kasus **sistem e-commerce sederhana**:

| Service | Tanggung jawab | Port | Database |
| --- | --- | --- | --- |
| `user-service` | Registrasi, login, profil, manajemen user | 3001 | in-memory |
| `product-service` | CRUD produk, kategori, stok, filter harga | 3002 | in-memory |

Keduanya berjalan sebagai proses terpisah dan hanya berkomunikasi lewat HTTP.

Repository: <https://github.com/eggnocent/user-service-matkul-BE> (branch `master`).

## Struktur repository

```text
praktikum-bed-08/
├── user-service/
│   ├── src/
│   │   ├── auth/                 # login + token simulasi
│   │   ├── common/               # decorator, guard, interceptor, filter, crypto
│   │   ├── users/                # controller, service, DTO, entity
│   │   ├── app.module.ts
│   │   ├── main.ts
│   │   └── setup-app.ts          # ValidationPipe + exception filter global
│   ├── test/app.e2e-spec.ts
│   └── package.json
├── product-service/
│   ├── src/
│   │   ├── common/               # salinan independen dari common/ user-service
│   │   ├── products/             # controller, service, DTO, entity
│   │   ├── users-client/         # HTTP client ke User Service
│   │   ├── app.module.ts
│   │   ├── main.ts
│   │   └── setup-app.ts
│   ├── test/app.e2e-spec.ts
│   └── package.json
└── docs/
    ├── laporan.md                # draft laporan praktikum
    └── testing-evidence.md       # transkrip pengujian curl
```

## Prasyarat

- Node.js **>= 20** (NestJS 12 tidak mendukung Node 18)
- npm (kedua service menyertakan `package-lock.json`, jadi `npm ci` aman dipakai)

## Menjalankan

Jalankan User Service lebih dulu karena Product Service memanggilnya.

```bash
# Terminal 1
cd user-service
npm ci
npm run start:dev          # http://localhost:3001

# Terminal 2
cd product-service
npm ci
npm run start:dev          # http://localhost:3002
```

Akun seed di User Service: `admin@example.com` / `admin12345`.

### Environment variable

| Variable | Service | Default | Keterangan |
| --- | --- | --- | --- |
| `PORT` | keduanya | 3001 / 3002 | Port HTTP |
| `USER_SERVICE_URL` | product-service | `http://localhost:3001` | Base URL User Service |
| `USER_SERVICE_TIMEOUT_MS` | product-service | `3000` | Timeout HTTP call antar-service |

Tidak ada file `.env` wajib; semua nilai punya default.

## Endpoint

### User Service (3001)

| Method | Path | Guard | Sukses | Error |
| --- | --- | --- | --- | --- |
| GET | `/users` | — | 200 | — |
| GET | `/users/:id` | — | 200 | 400 id bukan angka, 404 |
| POST | `/users` | — | 201 | 400 validasi, 409 email duplikat |
| PUT | `/users/:id` | `admin` | 200 | 400, 403, 404, 409 |
| DELETE | `/users/:id` | `admin` | 204 | 403, 404 |
| POST | `/auth/login` | — | 200 | 400, 401 |

### Product Service (3002)

| Method | Path | Guard | Sukses | Error |
| --- | --- | --- | --- | --- |
| GET | `/products?category=&minPrice=&maxPrice=` | — | 200 | 400 query tidak valid |
| GET | `/products/:id` | — | 200 | 400, 404 |
| POST | `/products` | — | 201 | 400, 409 slug duplikat |
| PUT | `/products/:id` | `admin` | 200 | 400, 403, 404, 409 |
| DELETE | `/products/:id` | `admin` | 204 | 403, 404 |

Semua response sukses dibungkus `TransformInterceptor`:

```json
{
  "statusCode": 200,
  "message": "Success",
  "data": {},
  "timestamp": "2026-12-09T12:53:01.513Z"
}
```

Semua error dibungkus `HttpExceptionFilter`:

```json
{
  "statusCode": 404,
  "message": "User dengan ID 999 tidak ditemukan",
  "error": "Not Found",
  "path": "/users/999",
  "timestamp": "2026-12-09T12:53:01.596Z"
}
```

## Contoh cURL

```bash
# User Service
curl http://localhost:3001/users
curl -X POST http://localhost:3001/users \
  -H "Content-Type: application/json" \
  -d '{"name":"Andi","email":"andi@example.com","password":"password123"}'

curl -X PUT http://localhost:3001/users/2 \
  -H "Content-Type: application/json" \
  -H "x-user-role: admin" \
  -d '{"name":"Andi Wijaya"}'

curl -X POST http://localhost:3001/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@example.com","password":"admin12345"}'

# Product Service
curl "http://localhost:3002/products?category=electronics&minPrice=100000"
curl -X POST http://localhost:3002/products \
  -H "Content-Type: application/json" \
  -d '{"name":"Keyboard","slug":"keyboard","price":500000,"stock":25,"category":"electronics","createdBy":2}'

curl -X DELETE http://localhost:3002/products/2 -H "x-user-role: admin"
```

`createdBy` divalidasi ke User Service. Jika user tidak ada, Product Service
mengembalikan `400`; jika User Service mati, `503`.

## Testing

Di masing-masing service:

```bash
npm test          # unit test (Vitest)
npm run test:e2e  # end-to-end test (Supertest)
npm run lint
npm run build
```

Hasil terakhir:

| Service | Unit | E2E |
| --- | --- | --- |
| user-service | 21 test | 11 test |
| product-service | 24 test | 12 test |

Semua lulus. Transkrip pengujian manual ada di `docs/testing-evidence.md`.

### Screenshot laporan

Screenshot untuk laporan sudah tersedia di `docs/screenshots/` dan sudah
dipasang di `docs/laporan.md`. Screenshot dibuat headless dari output cURL
asli. Untuk membuat ulang:

```bash
source ~/.nvm/nvm.sh && nvm use 22
python3 docs/tools/make_screenshots.py
```

Skrip itu mem-build kedua service, menjalankan test, menyalakan kedua service,
menjalankan skenario cURL, lalu merender PNG. Kebutuhan: `tree`, Pillow,
Pygments, dan font DejaVu Sans Mono. Skrip memerlukan port 3001/3002 kosong.
Untuk pengujian manual tanpa screenshot: `bash docs/curl-demo.sh`.

### Laporan PDF

`docs/laporan.pdf` dihasilkan dari `docs/laporan.md` (termasuk diagram Mermaid
dan gambar). Setelah mengisi nama/NIM/kelas atau mengubah isi laporan, build
ulang:

```bash
python3 docs/tools/build_pdf.py
```

Kebutuhan: Chrome/Chromium headless dan paket Python `markdown`. Skrip
mengunduh `mermaid.min.js` sekali ke cache bila belum ada (perlu internet).

## Catatan desain

1. **`category` ditambahkan ke product.** Modul meminta filter
   `?category=electronics`, tetapi `CreateProductDto` di modul tidak memuat
   `category`; tanpa field ini filter tidak mungkin diuji. Nilai default
   `general` dipakai bila tidak dikirim.
2. **Response product menyertakan `id` dan `createdAt`.** Tanpa `id`, client
   tidak bisa memanggil `PUT`/`DELETE`. DTO pada modul hanya menampilkan field
   bisnis.
3. **Password di-hash dengan `scrypt`.** Modul menandai penyimpanan password
   sebagai simulasi; hashing tetap dilakukan agar password tidak tersimpan
   sebagai teks biasa. Password tidak pernah masuk `UserResponseDto`.
4. **`UserResponseDto` memakai whitelist `@Expose`.** Dengan
   `excludeExtraneousValues: true`, hanya field ber-`@Expose` yang disalin,
   sehingga password (dan kolom internal baru) tidak bisa bocor. Tidak perlu
   field `password` ber-`@Exclude` yang tetap muncul sebagai properti
   `undefined`.
5. **Guard diterapkan pada operasi destruktif (`PUT`, `DELETE`).** Header
   `x-user-role` adalah simulasi otorisasi sesuai modul. `POST` dan `GET`
   dibiarkan terbuka agar registrasi dan katalog tetap dapat diakses.
6. **`common/` diduplikasi di kedua service.** Microservice harus bisa
   di-deploy sendiri; library bersama akan menciptakan coupling build. Ukuran
   duplikasinya kecil (empat file).
7. **Global exception filter.** Format error dibuat konsisten dengan envelope
   sukses, dan pesan error tak terduga tidak dibocorkan ke client.
8. **Token login bersifat simulasi.** Token opaque (`sim_...`) belum
   diverifikasi oleh guard; guard memakai header role, sesuai ketentuan modul.
9. **Penyimpanan in-memory.** Data hilang saat service di-restart; modul
   menyebut in-memory/SQLite terpisah sebagai pilihan praktik.
