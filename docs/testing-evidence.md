# Transkrip Pengujian Manual (cURL)

Dijalankan pada 9 Desember 2026 dengan Node.js 22.23.1, setelah `npm run build`
dan `node dist/main.js` pada kedua service. Output di bawah ini disalin apa
adanya dari terminal (tanggal/waktu dapat berbeda saat dijalankan ulang).

## User Service — `http://localhost:3001`

### 1. GET /users

```http
HTTP 200
{"statusCode":200,"message":"Success","data":[{"id":1,"name":"Administrator","email":"admin@example.com","role":"admin","createdAt":"2026-12-09T12:52:50.582Z"}],"timestamp":"2026-12-09T12:53:01.513Z"}
```

### 2. POST /users (valid)

```http
HTTP 201
{"statusCode":201,"message":"Success","data":{"id":2,"name":"Andi","email":"andi@example.com","role":"user","createdAt":"2026-12-09T12:53:01.570Z"},"timestamp":"2026-12-09T12:53:01.571Z"}
```

### 3. POST /users (email duplikat, beda kapitalisasi)

```http
HTTP 409
{"statusCode":409,"message":"Email sudah terdaftar","error":"Conflict","path":"/users","timestamp":"2026-12-09T12:53:01.581Z"}
```

### 4. POST /users (payload tidak valid)

```http
HTTP 400
{"statusCode":400,"message":["Email tidak valid","Password minimal 8 karakter"],"error":"Bad Request","path":"/users","timestamp":"2026-12-09T12:53:01.590Z"}
```

### 5. GET /users/999 (tidak ditemukan)

```http
HTTP 404
{"statusCode":404,"message":"User dengan ID 999 tidak ditemukan","error":"Not Found","path":"/users/999","timestamp":"2026-12-09T12:53:01.596Z"}
```

### 6. PUT /users/2 tanpa header role

```http
HTTP 403
{"statusCode":403,"message":"Akses ditolak: header x-user-role wajib diisi","error":"Forbidden","path":"/users/2","timestamp":"2026-12-09T12:53:01.603Z"}
```

### 7. PUT /users/2 dengan `x-user-role: admin`

```http
HTTP 200
{"statusCode":200,"message":"Success","data":{"id":2,"name":"Andi Wijaya","email":"andi@example.com","role":"user","createdAt":"2026-12-09T12:53:01.570Z"},"timestamp":"2026-12-09T12:53:01.617Z"}
```

### 8. POST /auth/login (berhasil)

```http
HTTP 200
{"statusCode":200,"message":"Success","data":{"accessToken":"sim_6b32bbcde96c4e36b85fe71518a49227","tokenType":"Bearer","expiresIn":3600,"user":{"id":1,"name":"Administrator","email":"admin@example.com","role":"admin","createdAt":"2026-12-09T12:52:50.582Z"}},"timestamp":"2026-12-09T12:53:01.684Z"}
```

### 9. POST /auth/login (password salah)

```http
HTTP 401
{"statusCode":401,"message":"Email atau password salah","error":"Unauthorized","path":"/auth/login","timestamp":"2026-12-09T12:53:01.725Z"}
```

### 10. DELETE /users/3 dengan admin

```http
HTTP 204
```

Diikuti `GET /users/3` → `404 User dengan ID 3 tidak ditemukan`.

## Product Service — `http://localhost:3002`

### 1. GET /products

```http
HTTP 200
{"statusCode":200,"message":"Success","data":[{"id":1,"name":"Laptop","slug":"laptop","price":15000000,"stock":10,"category":"electronics","description":"Laptop gaming","createdAt":"2026-12-09T12:52:50.542Z"}],"timestamp":"2026-12-09T12:53:08.122Z"}
```

### 2. GET /products?category=electronics&minPrice=100000

```http
HTTP 200
{"statusCode":200,"message":"Success","data":[{"id":1,"name":"Laptop","slug":"laptop","price":15000000,"stock":10,"category":"electronics","description":"Laptop gaming","createdAt":"2026-12-09T12:52:50.542Z"}],"timestamp":"2026-12-09T12:53:08.134Z"}
```

### 3. GET /products?minPrice=abc (query tidak valid)

```http
HTTP 400
{"statusCode":400,"message":["minPrice must not be less than 0","minPrice must be a number conforming to the specified constraints"],"error":"Bad Request","path":"/products?minPrice=abc","timestamp":"2026-12-09T12:53:08.147Z"}
```

### 4. POST /products dengan `createdBy: 2` (ada di User Service)

```http
HTTP 201
{"statusCode":201,"message":"Success","data":{"id":2,"name":"Keyboard","slug":"keyboard","price":500000,"stock":25,"category":"electronics","createdBy":2,"createdAt":"2026-12-09T12:53:08.187Z"},"timestamp":"2026-12-09T12:53:08.187Z"}
```

Log User Service menunjukkan panggilan antar-service:

```text
[Nest] LOG [HTTP] GET /users/2 200 0ms
```

### 5. POST /products dengan `createdBy: 999` (tidak ada)

```http
HTTP 400
{"statusCode":400,"message":"User dengan ID 999 tidak ditemukan di User Service","error":"Bad Request","path":"/products","timestamp":"2026-12-09T12:53:08.204Z"}
```

### 6. POST /products (slug duplikat)

```http
HTTP 409
{"statusCode":409,"message":"Slug sudah digunakan","error":"Conflict","path":"/products","timestamp":"2026-12-09T12:53:08.219Z"}
```

### 7. POST /products (payload tidak valid)

```http
HTTP 400
{"statusCode":400,"message":["Slug hanya boleh huruf kecil, angka, dan tanda hubung","price must be a positive number","stock must not be less than 0"],"error":"Bad Request","path":"/products","timestamp":"2026-12-09T12:53:08.239Z"}
```

### 8. GET /products/999

```http
HTTP 404
{"statusCode":404,"message":"Produk dengan ID 999 tidak ditemukan","error":"Not Found","path":"/products/999","timestamp":"2026-12-09T12:53:08.258Z"}
```

### 9. DELETE /products/2 tanpa header

```http
HTTP 403
{"statusCode":403,"message":"Akses ditolak: header x-user-role wajib diisi","error":"Forbidden","path":"/products/2","timestamp":"2026-12-09T12:53:08.279Z"}
```

### 10. DELETE /products/2 dengan admin

```http
HTTP 204
```

### 11. POST /products saat User Service tidak berjalan

Product Service dijalankan sendiri (User Service dimatikan), lalu
`createdBy: 2` dikirim:

```http
HTTP 503
{"statusCode":503,"message":"User Service tidak dapat dihubungi","error":"Service Unavailable","path":"/products","timestamp":"2026-12-09T12:56:57.540Z"}
```

## Automated tests

```text
user-service:
  npm test          -> 5 files, 21 tests passed
  npm run test:e2e  -> 1 file, 11 tests passed

product-service:
  npm test          -> 5 files, 24 tests passed
  npm run test:e2e  -> 1 file, 12 tests passed
```
