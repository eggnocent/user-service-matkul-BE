import {
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { UsersClientService } from './users-client.service.js';

const createResponse = (status: number): Response =>
  ({ status, ok: status >= 200 && status < 300 }) as Response;

describe('UsersClientService', () => {
  let service: UsersClientService;

  beforeEach(() => {
    service = new UsersClientService();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('resolves when the user exists', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(createResponse(200)));

    await expect(service.assertUserExists(1)).resolves.toBeUndefined();
  });

  it('throws BadRequest when the user is missing', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(createResponse(404)));

    await expect(service.assertUserExists(99)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('throws ServiceUnavailable when the User Service errors', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(createResponse(500)));

    await expect(service.assertUserExists(1)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('throws ServiceUnavailable when the User Service is unreachable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('ECONNREFUSED')));

    await expect(service.assertUserExists(1)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});
