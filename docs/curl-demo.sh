#!/usr/bin/env bash
# Menjalankan semua skenario pengujian dengan cURL, berurutan, dengan label.
# Prasyarat: user-service (3001) dan product-service (3002) sedang berjalan
# dan datanya masih segar (baru di-restart), karena skrip ini memakai id=2.
#
# Pemakaian:  bash docs/curl-demo.sh
set -u

U="${USER_SERVICE_URL:-http://localhost:3001}"
P="${PRODUCT_SERVICE_URL:-http://localhost:3002}"

req() {
  local label="$1"
  shift
  printf '\n\033[1m=== %s ===\033[0m\n' "$label"
  curl -sS -w '\nHTTP %{http_code}\n' "$@"
}

req "4.2 Create user (201)" \
  -X POST "$U/users" -H 'Content-Type: application/json' \
  -d '{"name":"Andi","email":"andi@example.com","password":"password123"}'

req "409 Email duplikat, beda kapitalisasi (409)" \
  -X POST "$U/users" -H 'Content-Type: application/json' \
  -d '{"name":"Andi Lain","email":"ANDI@example.com","password":"password123"}'

req "4.3 Validasi gagal (400)" \
  -X POST "$U/users" -H 'Content-Type: application/json' \
  -d '{"name":"Andi","email":"invalid-email","password":"123"}'

req "4.4 User tidak ditemukan (404)" "$U/users/999"

req "4.5 Envelope TransformInterceptor (200)" "$U/users"

req "4.6 Login berhasil (200)" \
  -X POST "$U/auth/login" -H 'Content-Type: application/json' \
  -d '{"email":"admin@example.com","password":"admin12345"}'

req "401 Login password salah (401)" \
  -X POST "$U/auth/login" -H 'Content-Type: application/json' \
  -d '{"email":"admin@example.com","password":"salah-password"}'

req "4.7 Guard tanpa header role (403)" \
  -X PUT "$U/users/2" -H 'Content-Type: application/json' \
  -d '{"name":"Andi Wijaya"}'

req "4.7 Guard dengan x-user-role: admin (200)" \
  -X PUT "$U/users/2" -H 'Content-Type: application/json' \
  -H 'x-user-role: admin' \
  -d '{"name":"Andi Wijaya"}'

req "4.8 Filter produk (200)" \
  "$P/products?category=electronics&minPrice=100000"

req "400 Query minPrice bukan angka (400)" "$P/products?minPrice=abc"

req "4.9 Create product, createdBy=2 ada di User Service (201)" \
  -X POST "$P/products" -H 'Content-Type: application/json' \
  -d '{"name":"Keyboard","slug":"keyboard","price":500000,"stock":25,"category":"electronics","createdBy":2}'

req "4.9 Create product, createdBy=999 tidak ada (400)" \
  -X POST "$P/products" -H 'Content-Type: application/json' \
  -d '{"name":"Mouse","slug":"mouse","price":150000,"stock":10,"createdBy":999}'

req "409 Slug duplikat (409)" \
  -X POST "$P/products" -H 'Content-Type: application/json' \
  -d '{"name":"Keyboard Lain","slug":"keyboard","price":100000,"stock":1}'

req "400 Payload produk tidak valid (400)" \
  -X POST "$P/products" -H 'Content-Type: application/json' \
  -d '{"name":"Gratis","slug":"Gratis!","price":0,"stock":-1}'

req "404 Produk tidak ditemukan (404)" "$P/products/999"

req "4.10 Hapus produk tanpa header role (403)" \
  -X DELETE "$P/products/2"

req "4.10 Hapus produk dengan admin (204)" \
  -X DELETE "$P/products/2" -H 'x-user-role: admin'
