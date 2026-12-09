import { UnauthorizedException } from '@nestjs/common';
import { UsersService } from '../users/users.service.js';
import { AuthService } from './auth.service.js';

describe('AuthService', () => {
  let authService: AuthService;

  beforeEach(async () => {
    const usersService = new UsersService();
    await usersService.onModuleInit();
    authService = new AuthService(usersService);
  });

  it('returns a simulated token and the user profile on valid credentials', async () => {
    const result = await authService.login({
      email: 'admin@example.com',
      password: 'admin12345',
    });

    expect(result.accessToken).toMatch(/^sim_[0-9a-f]{32}$/);
    expect(result.tokenType).toBe('Bearer');
    expect(result.expiresIn).toBe(3600);
    expect(result.user.email).toBe('admin@example.com');
    expect(result.user).not.toHaveProperty('password');
  });

  it('rejects a wrong password', async () => {
    await expect(
      authService.login({
        email: 'admin@example.com',
        password: 'salah-password',
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects an unknown email', async () => {
    await expect(
      authService.login({
        email: 'tidakada@example.com',
        password: 'admin12345',
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
