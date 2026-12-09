import { SetMetadata } from '@nestjs/common';

export const ROLES_KEY = 'roles';

/**
 * Declares which roles (sent by the client through the `x-user-role` header)
 * are allowed to call the decorated route.
 */
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);
