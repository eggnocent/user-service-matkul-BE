<div class="cover">
<p class="cover-title">Membangun API Microservices untuk Sistem <span class="nowrap">E-Commerce</span> dengan NestJS</p>
<img class="cover-logo" src="assets/amikom-logo.png" alt="Logo Universitas AMIKOM Yogyakarta">
<p class="cover-lecturer">Diampu oleh Hastari Utama, M.Cs.</p>
<p class="cover-author-label">Disusun oleh :</p>
<p class="cover-author">Egi Wiratama (25.01.5305)</p>
<div class="cover-institution">
<p>PROGRAM STUDI TEKNIK INFORMATIKA</p>
<p>FAKULTAS ILMU KOMPUTER</p>
<p>UNIVERSITAS AMIKOM YOGYAKARTA</p>
<p>TAHUN 2026</p>
</div>
</div>

<!-- TOC -->

# BAB I PENDAHULUAN

## 1.1 Latar Belakang

API merupakan antarmuka utama yang menghubungkan backend dengan frontend,
aplikasi mobile, maupun sistem lain. Kualitas API tidak hanya ditentukan oleh
fitur yang tersedia, tetapi juga oleh konsistensi format response, ketepatan
validasi input, dan keamanan akses. Pada praktikum sebelumnya aplikasi dibangun
sebagai satu proyek modular. Pada praktikum ini aplikasi dipecah menjadi dua
layanan independen dengan pendekatan *microservices*, yaitu **User Service** dan
**Product Service**, yang masing-masing dapat dikembangkan, dijalankan, dan
di-deploy secara terpisah.

NestJS menyediakan sejumlah building block yang mendukung kebutuhan tersebut:
*decorator* untuk mendefinisikan route, *DTO* dan *Validation Pipe* untuk
memvalidasi input, *Interceptor* untuk menyeragamkan response dan mencatat
waktu eksekusi, serta *Guard* untuk otorisasi. Praktikum ini menerapkan
seluruh building block tersebut pada dua service yang saling berkomunikasi
melalui HTTP.

## 1.2 Tujuan

1. Menjelaskan konsep microservices dan perbedaannya dengan monolith.
2. Menggunakan decorator NestJS (`@Get`, `@Post`, `@Put`, `@Delete`, `@Param`,
   `@Body`, `@Query`) untuk mendefinisikan route.
3. Membuat DTO dengan validasi `class-validator` dan `PartialType`.
4. Menerapkan `ValidationPipe` global yang ketat (`whitelist`,
   `forbidNonWhitelisted`, `transform`).
5. Membuat `TransformInterceptor` dan `LoggingInterceptor`.
6. Membuat `RolesGuard` untuk otorisasi berbasis role.
7. Membangun REST API Produk dan Pengguna dengan status code yang tepat.
8. Memisahkan User Service (port 3001) dan Product Service (port 3002) sebagai
   microservices independen.
9. Menguji API dengan cURL dan automated test (Vitest + Supertest).

## 1.3 Ruang Lingkup

- Data disimpan **in-memory** di masing-masing service, sesuai pilihan yang
  diperbolehkan modul. Data hilang saat service di-restart.
- Autentikasi dan otorisasi bersifat **simulasi**: login mengembalikan token
  opaque, sedangkan guard membaca header `x-user-role`.
- Tidak ada API Gateway; client memanggil masing-masing service secara
  langsung.

# BAB II PERANCANGAN

## 2.1 Arsitektur Microservices

```mermaid
flowchart LR
    Client([Client / Postman / cURL])

    subgraph US["User Service — port 3001"]
        UC["UsersController<br/>+ RolesGuard<br/>+ Interceptors"]
        AC["AuthController<br/>POST /auth/login"]
        USvc["UsersService"]
        UDB[("users<br/>in-memory")]
        UC --> USvc
        AC --> USvc
        USvc --> UDB
    end

    subgraph PS["Product Service — port 3002"]
        PC["ProductsController<br/>+ RolesGuard<br/>+ Interceptors"]
        PSvc["ProductsService"]
        UCl["UsersClientService<br/>(HTTP client)"]
        PDB[("products<br/>in-memory")]
        PC --> PSvc
        PSvc --> PDB
        PSvc --> UCl
    end

    Client -->|"GET/POST/PUT/DELETE /users"| UC
    Client -->|"POST /auth/login"| AC
    Client -->|"GET/POST/PUT/DELETE /products"| PC
    UCl -->|"GET /users/:id<br/>(validasi createdBy)"| UC
```

| Service | Port | Tanggung jawab | Data |
| --- | --- | --- | --- |
| User Service | 3001 | Registrasi, login, profil, manajemen user | `users` |
| Product Service | 3002 | CRUD produk, kategori, stok, filter harga | `products` |

Setiap service memiliki controller, service, DTO, dan penyimpanan sendiri.
Ketergantungan antar-service hanya berupa satu panggilan HTTP dari
`UsersClientService` milik Product Service ke endpoint `GET /users/:id` milik
User Service. Dengan demikian User Service tetap dapat berjalan tanpa Product
Service, dan Product Service dapat di-deploy ulang tanpa men-deploy User
Service.

## 2.2 Alur Request

```mermaid
flowchart TD
    A[Request masuk] --> B[Middleware]
    B --> C{Guard<br/>RolesGuard}
    C -- role tidak valid --> C1[403 Forbidden]
    C -- lolos / route publik --> D[Interceptor sebelum handler<br/>LoggingInterceptor]
    D --> E{ValidationPipe<br/>DTO valid?}
    E -- tidak --> E1[400 Bad Request]
    E -- ya --> F[Controller<br/>decorator @Get/@Post/...]
    F --> G[Service<br/>logika bisnis + data]
    G --> H[Interceptor setelah handler<br/>TransformInterceptor]
    H --> I[Response 2xx<br/>envelope konsisten]
    G -. error .-> J[HttpExceptionFilter]
    C1 --> J
    E1 --> J
    J --> K[Response 4xx/5xx<br/>envelope konsisten]
```

Urutan eksekusi yang diterapkan:

1. **Guard** berjalan sebelum pipe dan handler. `RolesGuard` membaca metadata
   `@Roles()` melalui `Reflector`. Jika route membutuhkan role dan header
   `x-user-role` tidak ada/tidak cocok, request langsung ditolak `403` tanpa
   menyentuh service.
2. **Interceptor (sebelum)** `LoggingInterceptor` mencatat method, URL, status,
   dan durasi. `TransformInterceptor` membungkus hasil handler setelah selesai.
3. **Pipe** `ValidationPipe` global mengubah payload menjadi instance DTO
   (`transform`), membuang properti yang tidak dideklarasikan (`whitelist`), dan
   menolak request yang membawa properti asing (`forbidNonWhitelisted`). Jika
   gagal, response `400` berisi daftar pesan per field.
4. **Controller** hanya mengekstrak data dari request memakai decorator dan
   memanggil service.
5. **Service** menjalankan logika bisnis dan melempar exception domain
   (`NotFoundException`, `ConflictException`, `BadRequestException`,
   `UnauthorizedException`, `ServiceUnavailableException`).
6. **Interceptor (setelah)** membungkus response sukses menjadi
   `{ statusCode, message, data, timestamp }`.
7. **Exception filter** menyeragamkan semua error menjadi
   `{ statusCode, message, error, path, timestamp }`.

## 2.3 Rancangan Data

**User**

| Field | Tipe | Aturan |
| --- | --- | --- |
| `id` | number | auto increment |
| `name` | string | wajib, maks. 100 karakter |
| `email` | string | wajib, format email, unik (case-insensitive) |
| `password` | string | wajib, min. 8 karakter, disimpan sebagai hash `scrypt` |
| `role` | `admin` \| `user` | opsional, default `user` |
| `createdAt` | Date | otomatis |

**Product**

| Field | Tipe | Aturan |
| --- | --- | --- |
| `id` | number | auto increment |
| `name` | string | wajib, maks. 150 karakter |
| `slug` | string | wajib, unik, pola `^[a-z0-9]+(-[a-z0-9]+)*$` |
| `price` | number | wajib, > 0, maks. 2 desimal |
| `stock` | number | wajib, bilangan bulat >= 0 |
| `category` | string | opsional, default `general` |
| `description` | string | opsional, maks. 500 karakter |
| `createdBy` | number | opsional, harus ada di User Service |
| `createdAt` | Date | otomatis |

## 2.4 Matriks Status Code

| Kebutuhan | Status | Exception |
| --- | --- | --- |
| Create berhasil | 201 | — (`@HttpCode(201)`) |
| Delete berhasil | 204 | — (`@HttpCode(204)`, body kosong) |
| Validasi gagal | 400 | `BadRequestException` dari `ValidationPipe` |
| Tidak ditemukan | 404 | `NotFoundException` |
| Email/slug duplikat | 409 | `ConflictException` |
| Role tidak diizinkan | 403 | `ForbiddenException` dari `RolesGuard` |
| Login gagal | 401 | `UnauthorizedException` |
| User Service mati | 503 | `ServiceUnavailableException` |

# BAB III IMPLEMENTASI

## 3.1 Struktur Direktori

```text
praktikum-bed-08/
├── user-service/
│   ├── src/
│   │   ├── auth/
│   │   │   ├── dto/login.dto.ts
│   │   │   ├── dto/login-response.dto.ts
│   │   │   ├── auth.controller.ts
│   │   │   ├── auth.module.ts
│   │   │   └── auth.service.ts
│   │   ├── common/
│   │   │   ├── crypto/password.util.ts
│   │   │   ├── decorators/roles.decorator.ts
│   │   │   ├── filters/http-exception.filter.ts
│   │   │   ├── guards/roles.guard.ts
│   │   │   └── interceptors/{transform,logging}.interceptor.ts
│   │   ├── users/
│   │   │   ├── dto/{create-user,update-user,user-response}.dto.ts
│   │   │   ├── entities/user.entity.ts
│   │   │   ├── enums/user-role.enum.ts
│   │   │   ├── users.controller.ts
│   │   │   ├── users.module.ts
│   │   │   └── users.service.ts
│   │   ├── app.module.ts
│   │   ├── setup-app.ts
│   │   └── main.ts
│   └── test/app.e2e-spec.ts
└── product-service/
    ├── src/
    │   ├── common/                  (salinan independen)
    │   ├── products/
    │   │   ├── dto/{create-product,update-product,query-products,product-response}.dto.ts
    │   │   ├── entities/product.entity.ts
    │   │   ├── products.controller.ts
    │   │   ├── products.module.ts
    │   │   └── products.service.ts
    │   ├── users-client/
    │   │   ├── users-client.module.ts
    │   │   └── users-client.service.ts
    │   ├── app.module.ts
    │   ├── setup-app.ts
    │   └── main.ts
    └── test/app.e2e-spec.ts
```

![Screenshot 3.1a — Struktur user-service](screenshots/3.1-struktur-user-service.png)

*Gambar 3.1a — Struktur direktori `user-service`.*

![Screenshot 3.1b — Struktur product-service](screenshots/3.1-struktur-product-service.png)

*Gambar 3.1b — Struktur direktori `product-service`.*

## 3.2 Konfigurasi Validation Pipe Global

Konfigurasi yang sama dipakai oleh server dan e2e test melalui `setup-app.ts`
agar perilaku pengujian identik dengan produksi.

```ts
// user-service/src/setup-app.ts dan product-service/src/setup-app.ts
export function configureApp(app: INestApplication): void {
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
      forbidUnknownValues: true,
    }),
  );
  app.useGlobalFilters(new HttpExceptionFilter());
}
```

`main.ts` memanggil `configureApp(app)` lalu `app.listen(PORT)` dengan default
3001 (User) dan 3002 (Product).

## 3.3 DTO dengan Validasi

```ts
// user-service/src/users/dto/create-user.dto.ts
export class CreateUserDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  readonly name!: string;

  @IsEmail({}, { message: 'Email tidak valid' })
  @IsNotEmpty()
  readonly email!: string;

  @IsString()
  @MinLength(8, { message: 'Password minimal 8 karakter' })
  @MaxLength(72)
  @IsNotEmpty()
  readonly password!: string;

  @IsOptional()
  @IsEnum(UserRole, { message: 'Role harus admin atau user' })
  readonly role?: UserRole;
}
```

```ts
// user-service/src/users/dto/update-user.dto.ts
export class UpdateUserDto extends PartialType(CreateUserDto) {}
```

```ts
// product-service/src/products/dto/create-product.dto.ts (potongan)
export class CreateProductDto {
  @IsString() @IsNotEmpty() @MaxLength(150)
  readonly name!: string;

  @IsString() @IsNotEmpty()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: 'Slug hanya boleh huruf kecil, angka, dan tanda hubung',
  })
  readonly slug!: string;

  @IsNumber({ maxDecimalPlaces: 2 }) @IsPositive()
  readonly price!: number;

  @IsInt() @Min(0)
  readonly stock!: number;

  @IsOptional() @IsString() @MaxLength(500)
  readonly description?: string;

  @IsOptional() @IsString() @MaxLength(50)
  readonly category?: string;

  @IsOptional() @IsInt() @IsPositive()
  readonly createdBy?: number;
}
```

```ts
// product-service/src/products/dto/query-products.dto.ts
export class QueryProductsDto {
  @IsOptional() @IsString()
  readonly category?: string;

  @IsOptional() @Type(() => Number) @IsNumber() @Min(0)
  readonly minPrice?: number;

  @IsOptional() @Type(() => Number) @IsNumber() @Min(0)
  readonly maxPrice?: number;
}
```

Response User memakai whitelist `@Expose`: hanya field yang diekspos yang
disalin oleh `plainToInstance(..., { excludeExtraneousValues: true })`,
sehingga password tidak pernah ikut terkirim.

```ts
// user-service/src/users/dto/user-response.dto.ts
export class UserResponseDto {
  @Expose() id!: number;
  @Expose() name!: string;
  @Expose() email!: string;
  @Expose() role!: UserRole;
  @Expose() createdAt!: Date;
}
```

![Screenshot 3.2a — CreateUserDto](screenshots/3.2-dto-create-user.png)

*Gambar 3.2a — `create-user.dto.ts` dengan decorator validasi.*

![Screenshot 3.2b — UserResponseDto](screenshots/3.2-dto-user-response.png)

*Gambar 3.2b — `user-response.dto.ts` hanya mengekspos field aman.*

![Screenshot 3.2c — CreateProductDto](screenshots/3.2-dto-create-product.png)

*Gambar 3.2c — `create-product.dto.ts` dengan aturan slug, harga, dan stok.*

## 3.4 Controller dan Decorator

```ts
// user-service/src/users/users.controller.ts (potongan)
@Controller('users')
@UseGuards(RolesGuard)
@UseInterceptors(LoggingInterceptor, TransformInterceptor)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  findAll(): Promise<UserResponseDto[]> { ... }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number): Promise<UserResponseDto> { ... }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body() createUserDto: CreateUserDto): Promise<UserResponseDto> { ... }

  @Put(':id')
  @Roles(UserRole.ADMIN)
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateUserDto: UpdateUserDto,
  ): Promise<UserResponseDto> { ... }

  @Delete(':id')
  @Roles(UserRole.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseIntPipe) id: number): Promise<void> { ... }
}
```

Product Service memakai pola yang sama, ditambah `@Query()` untuk filter:

```ts
// product-service/src/products/products.controller.ts (potongan)
@Get()
findAll(@Query() query: QueryProductsDto): Promise<ProductResponseDto[]> {
  return this.productsService.findAll(query);
}
```

![Screenshot 3.3a — UsersController](screenshots/3.3-controller-users.png)

*Gambar 3.3a — `users.controller.ts`.*

![Screenshot 3.3b — ProductsController](screenshots/3.3-controller-products.png)

*Gambar 3.3b — `products.controller.ts` dengan `@Query()`.*

## 3.5 Interceptor

```ts
// common/interceptors/transform.interceptor.ts (potongan)
@Injectable()
export class TransformInterceptor<T> implements NestInterceptor<T, Response<T> | T | undefined> {
  intercept(context: ExecutionContext, next: CallHandler<T>) {
    const response = context.switchToHttp().getResponse();
    return next.handle().pipe(
      map((data) => {
        if (response.statusCode === HttpStatus.NO_CONTENT || data == null) {
          return data; // 204 tidak boleh berisi body
        }
        return {
          statusCode: response.statusCode,
          message: 'Success',
          data,
          timestamp: new Date().toISOString(),
        };
      }),
    );
  }
}
```

`LoggingInterceptor` mencatat waktu respons dan juga status kegagalan:

```ts
return next.handle().pipe(
  tap(() => this.logger.log(
    `${request.method} ${request.originalUrl} ${response.statusCode} ${Date.now() - startedAt}ms`,
  )),
  catchError((error) => {
    this.logger.warn(
      `${request.method} ${request.originalUrl} ${error.status ?? 500} ${Date.now() - startedAt}ms`,
    );
    return throwError(() => error);
  }),
);
```

## 3.6 Guard

```ts
// common/guards/roles.guard.ts (potongan)
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!requiredRoles?.length) return true;

    const request = context.switchToHttp().getRequest<Request>();
    const role = request.headers['x-user-role'];
    if (typeof role !== 'string' || !role) {
      throw new ForbiddenException('Akses ditolak: header x-user-role wajib diisi');
    }
    if (!requiredRoles.includes(role)) {
      throw new ForbiddenException(`Akses ditolak: role "${role}" tidak diizinkan`);
    }
    return true;
  }
}
```

![Screenshot 3.4a — TransformInterceptor](screenshots/3.4-interceptor-transform.png)

*Gambar 3.4a — `transform.interceptor.ts`.*

![Screenshot 3.4b — LoggingInterceptor](screenshots/3.4-interceptor-logging.png)

*Gambar 3.4b — `logging.interceptor.ts`.*

![Screenshot 3.4c — RolesGuard](screenshots/3.4-guard-roles.png)

*Gambar 3.4c — `roles.guard.ts`.*

## 3.7 Komunikasi Antar-Service

Product Service memvalidasi `createdBy` sebelum menyimpan produk:

```ts
// product-service/src/users-client/users-client.service.ts (potongan)
async assertUserExists(userId: number): Promise<void> {
  let response: globalThis.Response;
  try {
    response = await fetch(`${this.baseUrl}/users/${userId}`, {
      signal: AbortSignal.timeout(this.timeoutMs),
    });
  } catch {
    throw new ServiceUnavailableException('User Service tidak dapat dihubungi');
  }

  if (response.status === 404) {
    throw new BadRequestException(
      `User dengan ID ${userId} tidak ditemukan di User Service`,
    );
  }
  if (!response.ok) {
    throw new ServiceUnavailableException(
      `User Service merespons dengan status ${response.status}`,
    );
  }
}
```

Pemanggilan dilakukan di `ProductsService.create()` dan `update()` hanya jika
`createdBy` dikirim, sehingga pembuatan produk tanpa pemilik tidak bergantung
pada User Service.

## 3.8 Exception Filter

`HttpExceptionFilter` global memastikan error memiliki bentuk yang konsisten
dengan envelope sukses. Error non-HTTP ditampilkan sebagai `500 Internal server
error` tanpa membocorkan stack trace ke client, tetapi tetap dicatat di log.

```ts
const status = exception instanceof HttpException
  ? exception.getStatus()
  : HttpStatus.INTERNAL_SERVER_ERROR;

response.status(status).json({
  statusCode: status,
  message,
  error,
  path: request.originalUrl,
  timestamp: new Date().toISOString(),
});
```

## 3.9 Riwayat Commit Git

Commit dibuat bertahap mengikuti unit logis: scaffold, User Service, Product
Service, pengujian, dan dokumentasi.

```bash
git log --oneline
```

![Screenshot 3.5 — Riwayat commit](screenshots/3.5-git-log.png)

*Gambar 3.5 — Riwayat commit (`git log --oneline --graph --decorate`).*

## 3.10 Catatan Penyimpangan dari Modul

| Modul | Implementasi | Alasan |
| --- | --- | --- |
| `CreateProductDto` tanpa `category` | `category` opsional, default `general` | Filter `?category=` tidak mungkin berfungsi tanpa field ini |
| `ProductResponseDto` tanpa `id` | Menyertakan `id` dan `createdAt` | Client membutuhkan `id` untuk `PUT`/`DELETE` |
| Password disimpan apa adanya ("simulasi") | Di-hash `scrypt` + salt | Menghindari penyimpanan password plain text |
| `@Exclude()` pada `password` | Whitelist `@Expose` | `@Exclude` menyisakan properti `undefined` pada instance; whitelist lebih ketat |
| Guard mengizinkan semua request | `@Roles('admin')` pada `PUT`/`DELETE` | Membuktikan guard benar-benar memblokir, sesuai fitur nilai plus |
| Tanpa format error global | `HttpExceptionFilter` | Bentuk error konsisten dan aman |
| Dua proyek `nest new` terpisah | Satu repository berisi dua proyek | Satu link pengumpulan; tiap folder tetap independen |

# BAB IV PENGUJIAN

## 4.1 Lingkungan Pengujian

| Item | Nilai |
| --- | --- |
| OS | Linux |
| Node.js | 22.23.1 |
| NestJS | 12.x |
| Test runner | Vitest 4.1.12 + Supertest 7 |
| Alat manual | cURL |

Kedua service dijalankan dari hasil build (`node dist/main.js`) pada port 3001
dan 3002.

## 4.2 Skenario dan Hasil

| No | Skenario | Request | Status diharapkan | Status aktual | Hasil |
| --- | --- | --- | --- | --- | --- |
| 1 | Ambil semua user | `GET /users` | 200 | 200 | Lulus |
| 2 | Buat user valid | `POST /users` | 201 | 201 | Lulus |
| 3 | Email duplikat (beda kapitalisasi) | `POST /users` | 409 | 409 | Lulus |
| 4 | Email tidak valid & password pendek | `POST /users` | 400 | 400 | Lulus |
| 5 | Properti asing (`isAdmin`) | `POST /users` | 400 | 400 | Lulus |
| 6 | User tidak ditemukan | `GET /users/999` | 404 | 404 | Lulus |
| 7 | ID bukan angka | `GET /users/abc` | 400 | 400 | Lulus |
| 8 | Update tanpa header role | `PUT /users/2` | 403 | 403 | Lulus |
| 9 | Update dengan role `user` | `PUT /users/2` | 403 | 403 | Lulus |
| 10 | Update dengan role `admin` | `PUT /users/2` | 200 | 200 | Lulus |
| 11 | Login valid | `POST /auth/login` | 200 | 200 | Lulus |
| 12 | Login password salah | `POST /auth/login` | 401 | 401 | Lulus |
| 13 | Hapus user (admin) | `DELETE /users/3` | 204 | 204 | Lulus |
| 14 | Ambil semua produk | `GET /products` | 200 | 200 | Lulus |
| 15 | Filter kategori + harga minimum | `GET /products?category=electronics&minPrice=100000` | 200 | 200 | Lulus |
| 16 | Query harga bukan angka | `GET /products?minPrice=abc` | 400 | 400 | Lulus |
| 17 | Buat produk dengan `createdBy` valid | `POST /products` | 201 | 201 | Lulus |
| 18 | `createdBy` tidak ada di User Service | `POST /products` | 400 | 400 | Lulus |
| 19 | Slug duplikat | `POST /products` | 409 | 409 | Lulus |
| 20 | Payload produk tidak valid | `POST /products` | 400 | 400 | Lulus |
| 21 | Produk tidak ditemukan | `GET /products/999` | 404 | 404 | Lulus |
| 22 | Hapus produk tanpa header role | `DELETE /products/2` | 403 | 403 | Lulus |
| 23 | Hapus produk (admin) | `DELETE /products/2` | 204 | 204 | Lulus |
| 24 | User Service tidak dapat dihubungi | `POST /products` + service mati | 503 | 503 | Lulus |

Transkrip lengkap request/response ada di `docs/testing-evidence.md`. Koleksi
request untuk Postman tersedia di `docs/postman-collection.json`.

## 4.3 Bukti Response

**Validasi gagal (400).** Dua aturan dilanggar sekaligus dan pesan keduanya
dikembalikan:

```json
{
  "statusCode": 400,
  "message": ["Email tidak valid", "Password minimal 8 karakter"],
  "error": "Bad Request",
  "path": "/users",
  "timestamp": "2026-12-09T12:53:01.590Z"
}
```

**Konflik (409).** Perbandingan email dilakukan case-insensitive:

```json
{
  "statusCode": 409,
  "message": "Email sudah terdaftar",
  "error": "Conflict",
  "path": "/users"
}
```

**Tidak ditemukan (404).**

```json
{
  "statusCode": 404,
  "message": "Produk dengan ID 999 tidak ditemukan",
  "error": "Not Found",
  "path": "/products/999"
}
```

**Format response sukses (TransformInterceptor).**

```json
{
  "statusCode": 201,
  "message": "Success",
  "data": {
    "id": 2,
    "name": "Keyboard",
    "slug": "keyboard",
    "price": 500000,
    "stock": 25,
    "category": "electronics",
    "createdBy": 2,
    "createdAt": "2026-12-09T12:53:08.187Z"
  },
  "timestamp": "2026-12-09T12:53:08.187Z"
}
```

**Inter-service call.** Log User Service saat Product Service memvalidasi
`createdBy=2`:

```text
[Nest] LOG [HTTP] GET /users/2 200 0ms
```

**Guard (403).**

```json
{
  "statusCode": 403,
  "message": "Akses ditolak: header x-user-role wajib diisi",
  "error": "Forbidden",
  "path": "/products/2"
}
```

## 4.4 Automated Test

```bash
# user-service
npm test          # 21 test lulus
npm run test:e2e  # 11 test lulus

# product-service
npm test          # 24 test lulus
npm run test:e2e  # 12 test lulus
```

Cakupan automated test:

- `UsersService`: pembuatan user, normalisasi email, hash password, konflik
  email, update parsial, update password, not found, delete.
- `AuthService`: login valid, password salah, email tidak dikenal.
- `ProductsService`: pembuatan produk, slug duplikat, filter kategori/harga,
  update parsial, validasi `createdBy`, delete.
- `UsersClientService`: user ada, 404, 5xx, service tidak dapat dihubungi.
- `RolesGuard`: route publik, role cocok, header hilang, role salah.
- `TransformInterceptor`: envelope sukses dan body 204 kosong.
- `HttpExceptionFilter`: format error HTTP, array pesan validasi, error tak
  terduga menjadi 500.
- E2E: seluruh status code dan bentuk response di atas, termasuk guard dan
  login.

![Screenshot 4.1a — Test user-service](screenshots/4.1-test-user-service.png)

*Gambar 4.1a — Hasil `npm test` (21 test) dan `npm run test:e2e` (11 test) pada
user-service.*

![Screenshot 4.1b — Test product-service](screenshots/4.1-test-product-service.png)

*Gambar 4.1b — Hasil `npm test` (24 test) dan `npm run test:e2e` (12 test) pada
product-service.*

## 4.5 Bukti Screenshot Pengujian Manual

Seluruh gambar di bawah dihasilkan dari eksekusi cURL yang sebenarnya terhadap
kedua service yang berjalan. Skrip reproduksinya ada di `docs/curl-demo.sh`,
sedangkan generator screenshot ada di `docs/tools/make_screenshots.py`.

![Screenshot 4.2 — Create user 201](screenshots/4.2-create-user.png)

*Gambar 4.2 — `POST /users` berhasil, status 201.*

![Screenshot 4.3 — Validasi gagal 400](screenshots/4.3-validation-error.png)

*Gambar 4.3 — Validasi gagal, status 400 dengan pesan per field.*

![Screenshot 4.4 — 404 Not Found](screenshots/4.4-not-found.png)

*Gambar 4.4 — User tidak ditemukan, status 404.*

![Screenshot 4.5 — Envelope TransformInterceptor](screenshots/4.5-transform-response.png)

*Gambar 4.5 — Format response konsisten dari `TransformInterceptor`.*

![Screenshot 4.6 — Login](screenshots/4.6-login.png)

*Gambar 4.6 — Login berhasil dan mengembalikan token simulasi.*

![Screenshot 4.7a — Guard 403](screenshots/4.7-guard-403.png)

*Gambar 4.7a — `PUT /users/2` tanpa header role ditolak 403.*

![Screenshot 4.7b — Guard 200](screenshots/4.7-guard-200.png)

*Gambar 4.7b — Request yang sama dengan `x-user-role: admin` berhasil.*

![Screenshot 4.8 — Filter produk](screenshots/4.8-filter-products.png)

*Gambar 4.8 — Filter `category` dan `minPrice`.*

![Screenshot 4.9a — createdBy valid](screenshots/4.9-inter-service-ok.png)

*Gambar 4.9a — Produk dibuat dengan `createdBy: 2` yang valid.*

![Screenshot 4.9b — createdBy tidak ada](screenshots/4.9-inter-service-missing.png)

*Gambar 4.9b — `createdBy: 999` ditolak 400 oleh hasil validasi User Service.*

![Screenshot 4.9c — Log User Service](screenshots/4.9-inter-service-log.png)

*Gambar 4.9c — Log User Service menunjukkan panggilan `GET /users/2 200` dari
Product Service.*

![Screenshot 4.10a — Delete 403](screenshots/4.10-delete-403.png)

*Gambar 4.10a — `DELETE /products/2` tanpa role ditolak 403.*

![Screenshot 4.10b — Delete 204](screenshots/4.10-delete-204.png)

*Gambar 4.10b — Delete dengan role admin mengembalikan 204 tanpa body.*

# BAB V KESIMPULAN

1. Dua microservice NestJS berhasil dibangun sebagai proyek terpisah: User
   Service pada port 3001 dan Product Service pada port 3002, masing-masing
   dengan controller, service, DTO, dan penyimpanan sendiri.
2. DTO berbasis class dengan `class-validator` dan `PartialType` berhasil
   memisahkan kontrak create dan update tanpa duplikasi aturan validasi.
   `ValidationPipe` global dengan `whitelist`, `forbidNonWhitelisted`, dan
   `transform` menolak payload tidak valid sekaligus mencegah *mass assignment*.
3. `TransformInterceptor` menghasilkan envelope response yang konsisten untuk
   semua endpoint sukses, sementara `HttpExceptionFilter` menyeragamkan bentuk
   error. `LoggingInterceptor` mencatat method, URL, status, dan durasi request.
4. `RolesGuard` berbasis metadata `@Roles()` dan header `x-user-role` berhasil
   memblokir operasi `PUT`/`DELETE` tanpa role `admin` (403) dan mengizinkannya
   saat header yang benar dikirim.
5. Komunikasi antar-service berjalan melalui HTTP: Product Service memvalidasi
   `createdBy` ke User Service, mengembalikan 400 bila user tidak ada dan 503
   bila layanan tidak dapat dihubungi.
6. Pengujian otomatis (21 + 11 test di User Service, 24 + 12 test di Product
   Service) dan pengujian manual 24 skenario memberikan hasil sesuai harapan.
7. Pemisahan service membuat batas domain jelas, tetapi menambah kompleksitas
   operasional: dua proses, dua basis data, dan kebutuhan menangani kegagalan
   jaringan antar-service. Untuk domain sekecil ini, monolith modular akan lebih
   sederhana; microservices memberi manfaat ketika service perlu di-scale atau
   di-deploy secara independen.

# LAMPIRAN

## A. Repository

- URL: <https://github.com/eggnocent/user-service-matkul-BE> (public)
- Branch: `master`

## B. Cara Menjalankan

```bash
cd user-service && npm ci && npm run start:dev
cd product-service && npm ci && npm run start:dev
```

Akun seed: `admin@example.com` / `admin12345`.

## C. Perintah Pengujian

```bash
npm test && npm run test:e2e && npm run lint && npm run build
```

## D. Konfigurasi Environment

| Variable | Default | Service |
| --- | --- | --- |
| `PORT` | 3001 / 3002 | keduanya |
| `USER_SERVICE_URL` | `http://localhost:3001` | product-service |
| `USER_SERVICE_TIMEOUT_MS` | `3000` | product-service |
