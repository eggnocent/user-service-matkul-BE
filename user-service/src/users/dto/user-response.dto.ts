import { Expose } from 'class-transformer';
import { UserRole } from '../enums/user-role.enum.js';

/**
 * Only `@Expose()` fields are copied by
 * `plainToInstance(..., { excludeExtraneousValues: true })`, so the stored
 * password (and any future internal column) can never leak through this DTO.
 */
export class UserResponseDto {
  @Expose()
  id!: number;

  @Expose()
  name!: string;

  @Expose()
  email!: string;

  @Expose()
  role!: UserRole;

  @Expose()
  createdAt!: Date;
}
