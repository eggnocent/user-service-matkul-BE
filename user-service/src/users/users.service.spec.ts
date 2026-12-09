import { ConflictException, NotFoundException } from '@nestjs/common';
import { verifyPassword } from '../common/crypto/password.util.js';
import { UserRole } from './enums/user-role.enum.js';
import { UsersService } from './users.service.js';

describe('UsersService', () => {
  let service: UsersService;

  beforeEach(() => {
    service = new UsersService();
  });

  it('seeds an admin on module init', async () => {
    await service.onModuleInit();

    const users = await service.findAll();
    expect(users).toHaveLength(1);
    expect(users[0].email).toBe('admin@example.com');
    expect(users[0].role).toBe(UserRole.ADMIN);
  });

  it('creates a user without exposing the password and normalises the email', async () => {
    const created = await service.create({
      name: 'Andi',
      email: '  Andi@Example.COM ',
      password: 'password123',
    });

    expect(created.id).toBe(1);
    expect(created.email).toBe('andi@example.com');
    expect(created.role).toBe(UserRole.USER);
    expect(created).not.toHaveProperty('password');

    const stored = await service.findByEmail('ANDI@example.com');
    expect(stored).toBeDefined();
    expect(stored?.password).not.toBe('password123');
    expect(await verifyPassword('password123', stored!.password)).toBe(true);
  });

  it('rejects a duplicate email regardless of casing', async () => {
    await service.create({
      name: 'Andi',
      email: 'andi@example.com',
      password: 'password123',
    });

    await expect(
      service.create({
        name: 'Andi Lain',
        email: 'ANDI@example.com',
        password: 'password123',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('throws NotFoundException for an unknown id', async () => {
    await expect(service.findOne(99)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('only updates the fields that were sent', async () => {
    const created = await service.create({
      name: 'Andi',
      email: 'andi@example.com',
      password: 'password123',
      role: UserRole.USER,
    });

    const updated = await service.update(created.id, { name: 'Andi Wijaya' });

    expect(updated.name).toBe('Andi Wijaya');
    expect(updated.email).toBe('andi@example.com');
    expect(updated.role).toBe(UserRole.USER);
    expect(updated.createdAt).toEqual(created.createdAt);

    const stored = await service.findByEmail('andi@example.com');
    expect(await verifyPassword('password123', stored!.password)).toBe(true);
  });

  it('re-hashes the password when it is updated', async () => {
    const created = await service.create({
      name: 'Andi',
      email: 'andi@example.com',
      password: 'password123',
    });

    await service.update(created.id, { password: 'password456' });

    const stored = await service.findByEmail('andi@example.com');
    expect(await verifyPassword('password456', stored!.password)).toBe(true);
    expect(await verifyPassword('password123', stored!.password)).toBe(false);
  });

  it('rejects an update that reuses another email', async () => {
    await service.create({
      name: 'Andi',
      email: 'andi@example.com',
      password: 'password123',
    });
    const budi = await service.create({
      name: 'Budi',
      email: 'budi@example.com',
      password: 'password123',
    });

    await expect(
      service.update(budi.id, { email: 'andi@example.com' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('allows keeping the current email on update', async () => {
    const created = await service.create({
      name: 'Andi',
      email: 'andi@example.com',
      password: 'password123',
    });

    const updated = await service.update(created.id, {
      email: 'andi@example.com',
    });

    expect(updated.email).toBe('andi@example.com');
  });

  it('removes a user and fails when removing it twice', async () => {
    const created = await service.create({
      name: 'Andi',
      email: 'andi@example.com',
      password: 'password123',
    });

    await service.remove(created.id);
    expect(await service.findAll()).toHaveLength(0);
    await expect(service.remove(created.id)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
