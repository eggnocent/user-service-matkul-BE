import { Expose } from 'class-transformer';

export class ProductResponseDto {
  @Expose()
  id!: number;

  @Expose()
  name!: string;

  @Expose()
  slug!: string;

  @Expose()
  price!: number;

  @Expose()
  stock!: number;

  @Expose()
  category!: string;

  @Expose()
  description?: string;

  @Expose()
  createdBy?: number;

  @Expose()
  createdAt!: Date;
}
