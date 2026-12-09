import { ConflictException, NotFoundException } from '@nestjs/common';
import { UsersClientService } from '../users-client/users-client.service.js';
import { ProductsService } from './products.service.js';

describe('ProductsService', () => {
  let service: ProductsService;
  let usersClient: { assertUserExists: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    usersClient = { assertUserExists: vi.fn().mockResolvedValue(undefined) };
    service = new ProductsService(
      usersClient as unknown as UsersClientService,
    );
  });

  it('returns the seeded product', async () => {
    const products = await service.findAll();

    expect(products).toHaveLength(1);
    expect(products[0]).toMatchObject({ slug: 'laptop', category: 'electronics' });
  });

  it('creates a product and defaults the category', async () => {
    const created = await service.create({
      name: 'Keyboard',
      slug: 'keyboard',
      price: 500_000,
      stock: 25,
    });

    expect(created).toMatchObject({
      id: 2,
      slug: 'keyboard',
      category: 'general',
      price: 500_000,
      stock: 25,
    });
  });

  it('rejects a duplicate slug with 409', async () => {
    await expect(
      service.create({
        name: 'Laptop Lain',
        slug: 'laptop',
        price: 1_000_000,
        stock: 1,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('filters by category and price range', async () => {
    await service.create({
      name: 'Kaos',
      slug: 'kaos',
      category: 'fashion',
      price: 100_000,
      stock: 5,
    });
    await service.create({
      name: 'Monitor',
      slug: 'monitor',
      category: 'electronics',
      price: 2_000_000,
      stock: 3,
    });

    await expect(service.findAll({ category: 'fashion' })).resolves.toHaveLength(
      1,
    );
    await expect(
      service.findAll({ category: 'electronics', minPrice: 5_000_000 }),
    ).resolves.toHaveLength(1);
    await expect(
      service.findAll({ category: 'electronics', maxPrice: 5_000_000 }),
    ).resolves.toHaveLength(1);
    await expect(service.findAll({ maxPrice: 50_000 })).resolves.toHaveLength(0);
  });

  it('validates createdBy against the User Service before saving', async () => {
    await service.create({
      name: 'Keyboard',
      slug: 'keyboard',
      price: 500_000,
      stock: 25,
      createdBy: 2,
    });

    expect(usersClient.assertUserExists).toHaveBeenCalledWith(2);
  });

  it('propagates the User Service error and does not save the product', async () => {
    usersClient.assertUserExists.mockRejectedValueOnce(new Error('not found'));

    await expect(
      service.create({
        name: 'Keyboard',
        slug: 'keyboard',
        price: 500_000,
        stock: 25,
        createdBy: 999,
      }),
    ).rejects.toThrow('not found');

    expect(await service.findAll()).toHaveLength(1);
  });

  it('only updates the fields that were sent', async () => {
    const updated = await service.update(1, { price: 12_000_000 });

    expect(updated).toMatchObject({
      id: 1,
      name: 'Laptop',
      price: 12_000_000,
      stock: 10,
    });
  });

  it('rejects a slug already used by another product on update', async () => {
    await service.create({
      name: 'Keyboard',
      slug: 'keyboard',
      price: 500_000,
      stock: 25,
    });

    await expect(
      service.update(2, { slug: 'laptop' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('allows keeping the current slug on update', async () => {
    const updated = await service.update(1, { slug: 'laptop' });

    expect(updated.slug).toBe('laptop');
  });

  it('throws NotFoundException for an unknown id', async () => {
    await expect(service.findOne(999)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(service.remove(999)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('removes a product', async () => {
    await service.remove(1);

    expect(await service.findAll()).toHaveLength(0);
  });
});
