import { ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from './roles.guard.js';

describe('RolesGuard', () => {
  const contextWithHeaders = (headers: Record<string, string>) =>
    ({
      getHandler: () => undefined,
      getClass: () => undefined,
      switchToHttp: () => ({
        getRequest: () => ({ headers }),
      }),
    }) as any;

  const reflectorReturning = (roles: string[] | undefined) =>
    ({ getAllAndOverride: () => roles }) as unknown as Reflector;

  it('allows routes that do not require a role', () => {
    const guard = new RolesGuard(reflectorReturning(undefined));

    expect(guard.canActivate(contextWithHeaders({}))).toBe(true);
  });

  it('allows a role listed in @Roles()', () => {
    const guard = new RolesGuard(reflectorReturning(['admin']));

    expect(
      guard.canActivate(contextWithHeaders({ 'x-user-role': 'admin' })),
    ).toBe(true);
  });

  it('rejects a missing x-user-role header', () => {
    const guard = new RolesGuard(reflectorReturning(['admin']));

    expect(() => guard.canActivate(contextWithHeaders({}))).toThrow(
      ForbiddenException,
    );
  });

  it('rejects a role that is not allowed', () => {
    const guard = new RolesGuard(reflectorReturning(['admin']));

    expect(() =>
      guard.canActivate(contextWithHeaders({ 'x-user-role': 'user' })),
    ).toThrow(ForbiddenException);
  });
});
