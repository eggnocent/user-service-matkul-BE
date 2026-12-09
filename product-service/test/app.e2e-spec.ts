import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/setup-app.js';
import { UsersClientService } from '../src/users-client/users-client.service.js';

describe('Product Service (e2e)', () => {
  let app: INestApplication;
  const assertUserExists = vi.fn().mockResolvedValue(undefined);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(UsersClientService)
      .useValue({ assertUserExists })
      .compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  afterEach(() => {
    assertUserExists.mockClear();
  });

  it('returns the seeded product in the response envelope', async () => {
    const response = await request(app.getHttpServer())
      .get('/products')
      .expect(200);

    expect(response.body).toMatchObject({
      statusCode: 200,
      message: 'Success',
      data: [expect.objectContaining({ slug: 'laptop' })],
    });
    expect(response.body.timestamp).toEqual(expect.any(String));
  });

  it('filters products by category and minimum price', async () => {
    const matching = await request(app.getHttpServer())
      .get('/products?category=electronics&minPrice=100000')
      .expect(200);

    expect(matching.body.data).toHaveLength(1);

    const empty = await request(app.getHttpServer())
      .get('/products?category=fashion')
      .expect(200);

    expect(empty.body.data).toHaveLength(0);
  });

  it('rejects a non-numeric minPrice', async () => {
    const response = await request(app.getHttpServer())
      .get('/products?minPrice=abc')
      .expect(400);

    expect(response.body.statusCode).toBe(400);
  });

  it('creates a product with 201', async () => {
    const response = await request(app.getHttpServer())
      .post('/products')
      .send({
        name: 'Keyboard',
        slug: 'keyboard',
        price: 500000,
        stock: 25,
        category: 'electronics',
      })
      .expect(201);

    expect(response.body).toMatchObject({
      statusCode: 201,
      message: 'Success',
      data: {
        id: 2,
        slug: 'keyboard',
        category: 'electronics',
      },
    });
  });

  it('validates createdBy through the User Service', async () => {
    await request(app.getHttpServer())
      .post('/products')
      .send({
        name: 'Mouse',
        slug: 'mouse',
        price: 150000,
        stock: 10,
        createdBy: 2,
      })
      .expect(201);

    expect(assertUserExists).toHaveBeenCalledWith(2);
  });

  it('rejects a duplicate slug with 409 Conflict', async () => {
    const response = await request(app.getHttpServer())
      .post('/products')
      .send({
        name: 'Keyboard Lain',
        slug: 'keyboard',
        price: 100000,
        stock: 1,
      })
      .expect(409);

    expect(response.body).toMatchObject({
      statusCode: 409,
      message: 'Slug sudah digunakan',
      error: 'Conflict',
    });
  });

  it('rejects an invalid payload with 400', async () => {
    const response = await request(app.getHttpServer())
      .post('/products')
      .send({ name: 'Gratis', slug: 'Gratis!', price: 0, stock: -1 })
      .expect(400);

    expect(response.body.message).toEqual(
      expect.arrayContaining([
        'Slug hanya boleh huruf kecil, angka, dan tanda hubung',
        'price must be a positive number',
        'stock must not be less than 0',
      ]),
    );
  });

  it('rejects unknown properties', async () => {
    const response = await request(app.getHttpServer())
      .post('/products')
      .send({
        name: 'Keyboard',
        slug: 'keyboard-2',
        price: 500000,
        stock: 1,
        discount: 10,
      })
      .expect(400);

    expect(response.body.message).toEqual(
      expect.arrayContaining(['property discount should not exist']),
    );
  });

  it('returns 404 for an unknown product', async () => {
    const response = await request(app.getHttpServer())
      .get('/products/999')
      .expect(404);

    expect(response.body).toMatchObject({
      statusCode: 404,
      message: 'Produk dengan ID 999 tidak ditemukan',
      error: 'Not Found',
    });
  });

  it('blocks update and delete without an admin role header', async () => {
    await request(app.getHttpServer())
      .put('/products/2')
      .send({ price: 400000 })
      .expect(403);

    await request(app.getHttpServer()).delete('/products/2').expect(403);
  });

  it('updates a product as an admin', async () => {
    const response = await request(app.getHttpServer())
      .put('/products/2')
      .set('x-user-role', 'admin')
      .send({ price: 450000 })
      .expect(200);

    expect(response.body.data).toMatchObject({ id: 2, price: 450000 });
  });

  it('deletes a product as an admin and returns 204', async () => {
    const response = await request(app.getHttpServer())
      .delete('/products/2')
      .set('x-user-role', 'admin')
      .expect(204);

    expect(response.text).toBe('');
    await request(app.getHttpServer())
      .get('/products/2')
      .expect(404);
  });
});
