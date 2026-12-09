import {
  CallHandler,
  ExecutionContext,
  HttpStatus,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable, map } from 'rxjs';

export interface Response<T> {
  statusCode: number;
  message: string;
  data: T;
  timestamp: string;
}

@Injectable()
export class TransformInterceptor<T>
  implements NestInterceptor<T, Response<T> | T | undefined>
{
  intercept(
    context: ExecutionContext,
    next: CallHandler<T>,
  ): Observable<Response<T> | T | undefined> {
    const response = context.switchToHttp().getResponse();

    return next.handle().pipe(
      map((data) => {
        // A 204 response must not carry a body, and an explicit null/undefined
        // result (e.g. DELETE) is not worth wrapping.
        if (
          response.statusCode === HttpStatus.NO_CONTENT ||
          data === undefined ||
          data === null
        ) {
          return data;
        }

        return {
          statusCode: response.statusCode,
          message: 'Success',
          data,
          timestamp: new Date().toISOString(),
        };
      }),
    );
  }
}
