import {
  ArgumentsHost,
  BadRequestException,
  HttpStatus,
  NotFoundException,
} from '@nestjs/common';
import { HttpExceptionFilter } from './http-exception.filter.js';

describe('HttpExceptionFilter', () => {
  const hostFor = () => {
    const json = vi.fn();
    const status = vi.fn(() => ({ json }));
    const host = {
      switchToHttp: () => ({
        getResponse: () => ({ status }),
        getRequest: () => ({ method: 'GET', originalUrl: '/users/99' }),
      }),
    } as unknown as ArgumentsHost;

    return { host, status, json };
  };

  it('formats an HttpException with status and message', () => {
    const { host, status, json } = hostFor();
    const filter = new HttpExceptionFilter();

    filter.catch(new NotFoundException('User tidak ditemukan'), host);

    expect(status).toHaveBeenCalledWith(HttpStatus.NOT_FOUND);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: HttpStatus.NOT_FOUND,
        message: 'User tidak ditemukan',
        error: 'Not Found',
        path: '/users/99',
      }),
    );
  });

  it('keeps validation message arrays intact', () => {
    const { host, json } = hostFor();
    const filter = new HttpExceptionFilter();

    filter.catch(
      new BadRequestException(['email must be an email', 'password too short']),
      host,
    );

    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: HttpStatus.BAD_REQUEST,
        message: ['email must be an email', 'password too short'],
      }),
    );
  });

  it('hides unexpected errors behind a 500 response', () => {
    const { host, status, json } = hostFor();
    const filter = new HttpExceptionFilter();

    filter.catch(new Error('database exploded'), host);

    expect(status).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
        message: 'Internal server error',
      }),
    );
  });
});
