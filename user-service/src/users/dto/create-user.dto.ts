import {
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { UserRole } from '../enums/user-role.enum.js';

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
