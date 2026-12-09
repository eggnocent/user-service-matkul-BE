import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { UsersClientService } from '../users-client/users-client.service.js';
import { CreateProductDto } from './dto/create-product.dto.js';
import { ProductResponseDto } from './dto/product-response.dto.js';
import { QueryProductsDto } from './dto/query-products.dto.js';
import { UpdateProductDto } from './dto/update-product.dto.js';
import { Product } from './entities/product.entity.js';

const normalizeSlug = (slug: string): string => slug.trim().toLowerCase();

@Injectable()
export class ProductsService {
  private readonly products: Product[] = [
    {
      id: 1,
      name: 'Laptop',
      slug: 'laptop',
      price: 15_000_000,
      stock: 10,
      category: 'electronics',
      description: 'Laptop gaming',
      createdAt: new Date(),
    },
  ];
  private nextId = 2;

  constructor(private readonly usersClient: UsersClientService) {}

  async findAll(query: QueryProductsDto = {}): Promise<ProductResponseDto[]> {
    const { category, minPrice, maxPrice } = query;

    return this.products
      .filter((product) => {
        if (category !== undefined && product.category !== category) {
          return false;
        }
        if (minPrice !== undefined && product.price < minPrice) {
          return false;
        }
        if (maxPrice !== undefined && product.price > maxPrice) {
          return false;
        }
        return true;
      })
      .map((product) => this.toResponse(product));
  }

  async findOne(id: number): Promise<ProductResponseDto> {
    return this.toResponse(this.findEntityOrFail(id));
  }

  async create(createProductDto: CreateProductDto): Promise<ProductResponseDto> {
    const slug = normalizeSlug(createProductDto.slug);
    this.assertSlugAvailable(slug);

    if (createProductDto.createdBy !== undefined) {
      await this.usersClient.assertUserExists(createProductDto.createdBy);
    }

    const product: Product = {
      id: this.nextId++,
      name: createProductDto.name,
      slug,
      price: createProductDto.price,
      stock: createProductDto.stock,
      category: createProductDto.category ?? 'general',
      description: createProductDto.description,
      createdBy: createProductDto.createdBy,
      createdAt: new Date(),
    };

    this.products.push(product);
    return this.toResponse(product);
  }

  async update(
    id: number,
    updateProductDto: UpdateProductDto,
  ): Promise<ProductResponseDto> {
    const index = this.findIndexOrFail(id);
    const current = this.products[index];

    if (updateProductDto.slug !== undefined) {
      this.assertSlugAvailable(normalizeSlug(updateProductDto.slug), id);
    }

    if (updateProductDto.createdBy !== undefined) {
      await this.usersClient.assertUserExists(updateProductDto.createdBy);
    }

    const updated: Product = {
      ...current,
      ...(updateProductDto.name !== undefined
        ? { name: updateProductDto.name }
        : {}),
      ...(updateProductDto.slug !== undefined
        ? { slug: normalizeSlug(updateProductDto.slug) }
        : {}),
      ...(updateProductDto.price !== undefined
        ? { price: updateProductDto.price }
        : {}),
      ...(updateProductDto.stock !== undefined
        ? { stock: updateProductDto.stock }
        : {}),
      ...(updateProductDto.description !== undefined
        ? { description: updateProductDto.description }
        : {}),
      ...(updateProductDto.category !== undefined
        ? { category: updateProductDto.category }
        : {}),
      ...(updateProductDto.createdBy !== undefined
        ? { createdBy: updateProductDto.createdBy }
        : {}),
    };

    this.products[index] = updated;
    return this.toResponse(updated);
  }

  async remove(id: number): Promise<void> {
    const index = this.findIndexOrFail(id);
    this.products.splice(index, 1);
  }

  private toResponse(product: Product): ProductResponseDto {
    return plainToInstance(ProductResponseDto, product, {
      excludeExtraneousValues: true,
    });
  }

  private assertSlugAvailable(slug: string, excludeId?: number): void {
    const owner = this.products.find(
      (product) => product.slug === slug && product.id !== excludeId,
    );
    if (owner) {
      throw new ConflictException('Slug sudah digunakan');
    }
  }

  private findIndexOrFail(id: number): number {
    const index = this.products.findIndex((product) => product.id === id);
    if (index === -1) {
      throw new NotFoundException(`Produk dengan ID ${id} tidak ditemukan`);
    }
    return index;
  }

  private findEntityOrFail(id: number): Product {
    return this.products[this.findIndexOrFail(id)];
  }
}
