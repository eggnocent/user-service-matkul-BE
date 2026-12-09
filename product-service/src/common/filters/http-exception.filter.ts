import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';

interface ErrorBody {
  message?: string | string[];
  error?: string;
}

/**
 * Normalises every error into the same envelope the TransformInterceptor uses
 * for successful responses, so clients never have to guess the shape.
 */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const response = http.getResponse<Response>();
    const request = http.getRequest<Request>();

    const isHttpException = exception instanceof HttpException;
    const status = isHttpException
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;

    if (!isHttpException) {
      this.logger.error(
        `Unhandled exception on ${request.method} ${request.originalUrl}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    const body = isHttpException ? exception.getResponse() : undefined;
    const message =
      typeof body === 'string'
        ? body
        : (body as ErrorBody | undefined)?.message ??
          (isHttpException ? exception.message : 'Internal server error');
    const error =
      (typeof body === 'object' ? (body as ErrorBody | undefined)?.error : undefined) ??
      (isHttpException ? exception.name : 'Internal Server Error');

    response.status(status).json({
      statusCode: status,
      message,
      error,
      path: request.originalUrl,
      timestamp: new Date().toISOString(),
    });
  }
}
