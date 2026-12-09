import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/setup-app.js';

describe('User Service (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns the seeded admin without its password', async () => {
    const response = await request(app.getHttpServer()).get('/users').expect(200);

    expect(response.body.statusCode).toBe(200);
    expect(response.body.message).toBe('Success');
    expect(response.body.timestamp).toEqual(expect.any(String));
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0].email).toBe('admin@example.com');
    expect(response.body.data[0]).not.toHaveProperty('password');
  });

  it('creates a user and returns 201 with the wrapped response', async () => {
    const response = await request(app.getHttpServer())
      .post('/users')
      .send({
        name: 'Andi',
        email: 'andi@example.com',
        password: 'password123',
      })
      .expect(201);

    expect(response.body).toMatchObject({
      statusCode: 201,
      message: 'Success',
      data: {
        id: expect.any(Number),
        name: 'Andi',
        email: 'andi@example.com',
        role: 'user',
      },
    });
    expect(response.body.data).not.toHaveProperty('password');
  });

  it('rejects a duplicate email with 409 Conflict', async () => {
    const response = await request(app.getHttpServer())
      .post('/users')
      .send({
        name: 'Andi Lain',
        email: 'ANDI@example.com',
        password: 'password123',
      })
      .expect(409);

    expect(response.body).toMatchObject({
      statusCode: 409,
      message: 'Email sudah terdaftar',
      error: 'Conflict',
    });
  });

  it('rejects an invalid payload with 400 and field messages', async () => {
    const response = await request(app.getHttpServer())
      .post('/users')
      .send({ name: 'Andi', email: 'invalid-email', password: '123' })
      .expect(400);

    expect(response.body.statusCode).toBe(400);
    expect(response.body.message).toEqual(
      expect.arrayContaining([
        'Email tidak valid',
        'Password minimal 8 karakter',
      ]),
    );
  });

  it('rejects unknown properties because of forbidNonWhitelisted', async () => {
    const response = await request(app.getHttpServer())
      .post('/users')
      .send({
        name: 'Andi',
        email: 'andi2@example.com',
        password: 'password123',
        isAdmin: true,
      })
      .expect(400);

    expect(response.body.message).toEqual(
      expect.arrayContaining(['property isAdmin should not exist']),
    );
  });

  it('returns 404 when the user does not exist', async () => {
    const response = await request(app.getHttpServer())
      .get('/users/999')
      .expect(404);

    expect(response.body).toMatchObject({
      statusCode: 404,
      message: 'User dengan ID 999 tidak ditemukan',
      error: 'Not Found',
    });
  });

  it('returns 400 when the id is not a number', async () => {
    await request(app.getHttpServer()).get('/users/abc').expect(400);
  });

  it('blocks update and delete without an admin role header', async () => {
    await request(app.getHttpServer())
      .put('/users/2')
      .send({ name: 'Nama Baru' })
      .expect(403);

    await request(app.getHttpServer())
      .put('/users/2')
      .set('x-user-role', 'user')
      .send({ name: 'Nama Baru' })
      .expect(403);

    await request(app.getHttpServer()).delete('/users/2').expect(403);
  });

  it('updates a user as an admin', async () => {
    const response = await request(app.getHttpServer())
      .put('/users/2')
      .set('x-user-role', 'admin')
      .send({ name: 'Andi Wijaya' })
      .expect(200);

    expect(response.body.data).toMatchObject({
      id: 2,
      name: 'Andi Wijaya',
      email: 'andi@example.com',
    });
  });

  it('deletes a user as an admin and returns 204 without a body', async () => {
    const response = await request(app.getHttpServer())
      .delete('/users/2')
      .set('x-user-role', 'admin')
      .expect(204);

    expect(response.text).toBe('');

    await request(app.getHttpServer())
      .delete('/users/2')
      .set('x-user-role', 'admin')
      .expect(404);
  });

  it('logs in with valid credentials and rejects invalid ones', async () => {
    const success = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'admin@example.com', password: 'admin12345' })
      .expect(200);

    expect(success.body.data.accessToken).toMatch(/^sim_[0-9a-f]{32}$/);
    expect(success.body.data.user).not.toHaveProperty('password');

    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'admin@example.com', password: 'salah-password' })
      .expect(401);
  });
});
