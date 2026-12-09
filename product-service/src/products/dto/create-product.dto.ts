import {
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateProductDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  readonly name!: string;

  @IsString()
  @IsNotEmpty()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: 'Slug hanya boleh huruf kecil, angka, dan tanda hubung',
  })
  readonly slug!: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  readonly price!: number;

  @IsInt()
  @Min(0)
  readonly stock!: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  readonly description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  readonly category?: string;

  @IsOptional()
  @IsInt()
  @IsPositive()
  readonly createdBy?: number;
}
