import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { ROLES_KEY } from '../decorators/roles.decorator.js';

/**
 * Simulated role guard: the client states its role in the `x-user-role` header
 * instead of a verified JWT. Routes without `@Roles()` stay open.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request>();
    const role = request.headers['x-user-role'];

    if (typeof role !== 'string' || role.length === 0) {
      throw new ForbiddenException(
        'Akses ditolak: header x-user-role wajib diisi',
      );
    }

    if (!requiredRoles.includes(role)) {
      throw new ForbiddenException(
        `Akses ditolak: role "${role}" tidak diizinkan`,
      );
    }

    return true;
  }
}
