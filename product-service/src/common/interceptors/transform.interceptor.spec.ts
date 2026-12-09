import { CallHandler, ExecutionContext, HttpStatus } from '@nestjs/common';
import { firstValueFrom, of } from 'rxjs';
import { TransformInterceptor } from './transform.interceptor.js';

describe('TransformInterceptor', () => {
  const contextFor = (statusCode: number) =>
    ({
      switchToHttp: () => ({ getResponse: () => ({ statusCode }) }),
    }) as unknown as ExecutionContext;

  const nextReturning = (value: unknown) =>
    ({ handle: () => of(value) }) as CallHandler;

  it('wraps successful responses with a consistent envelope', async () => {
    const interceptor = new TransformInterceptor();
    const result = await firstValueFrom(
      interceptor.intercept(contextFor(201), nextReturning({ id: 1 })),
    );

    expect(result).toMatchObject({
      statusCode: 201,
      message: 'Success',
      data: { id: 1 },
    });
    expect(typeof (result as { timestamp: string }).timestamp).toBe('string');
  });

  it('does not wrap a 204 response so the body stays empty', async () => {
    const interceptor = new TransformInterceptor();
    const result = await firstValueFrom(
      interceptor.intercept(
        contextFor(HttpStatus.NO_CONTENT),
        nextReturning(undefined),
      ),
    );

    expect(result).toBeUndefined();
  });
});
