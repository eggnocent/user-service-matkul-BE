import { Logger, ServiceUnavailableException, Injectable, BadRequestException } from '@nestjs/common';

@Injectable()
export class UsersClientService {
  private readonly logger = new Logger(UsersClientService.name);
  private readonly baseUrl =
    process.env.USER_SERVICE_URL ?? 'http://localhost:3001';
  private readonly timeoutMs = Number(
    process.env.USER_SERVICE_TIMEOUT_MS ?? 3000,
  );

  /**
   * Inter-service call used to validate the `createdBy` field against the User
   * Service, which owns the user data.
   */
  async assertUserExists(userId: number): Promise<void> {
    let response: globalThis.Response;

    try {
      response = await fetch(`${this.baseUrl}/users/${userId}`, {
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (error) {
      this.logger.error(
        `User Service unreachable at ${this.baseUrl}: ${error instanceof Error ? error.message : String(error)}`,
      );
      throw new ServiceUnavailableException(
        'User Service tidak dapat dihubungi',
      );
    }

    if (response.status === 404) {
      throw new BadRequestException(
        `User dengan ID ${userId} tidak ditemukan di User Service`,
      );
    }

    if (!response.ok) {
      throw new ServiceUnavailableException(
        `User Service merespons dengan status ${response.status}`,
      );
    }
  }
}
