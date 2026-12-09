import { randomUUID } from 'node:crypto';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { verifyPassword } from '../common/crypto/password.util.js';
import { UsersService } from '../users/users.service.js';
import { LoginResponseDto } from './dto/login-response.dto.js';
import { LoginDto } from './dto/login.dto.js';

const TOKEN_TTL_SECONDS = 3600;

@Injectable()
export class AuthService {
  constructor(private readonly usersService: UsersService) {}

  /**
   * Simulated sign-in: returns an opaque token instead of a signed JWT. The
   * rest of the API trusts the `x-user-role` header, as the practicum asks.
   */
  async login(loginDto: LoginDto): Promise<LoginResponseDto> {
    const user = await this.usersService.findByEmail(loginDto.email);
    const passwordMatches =
      user !== undefined &&
      (await verifyPassword(loginDto.password, user.password));

    if (!user || !passwordMatches) {
      throw new UnauthorizedException('Email atau password salah');
    }

    return {
      accessToken: `sim_${randomUUID().replaceAll('-', '')}`,
      tokenType: 'Bearer',
      expiresIn: TOKEN_TTL_SECONDS,
      user: this.usersService.toResponse(user),
    };
  }
}
