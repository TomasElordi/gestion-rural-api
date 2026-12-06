import { ExecutionContext, HttpException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RateLimitGuard } from './rate-limit.guard';
import { RateLimitService } from './rate-limit.service';
import { RATE_LIMIT_KEY, RateLimitOptions } from './rate-limit.decorator';

function makeContext(body: unknown, ip = '1.2.3.4') {
  const headers: Record<string, string> = {};
  const res = {
    setHeader: jest.fn((k: string, v: string) => (headers[k] = v)),
  };
  const req = { body, ip, headers: {}, socket: {} };
  const handler = () => undefined;
  const ctx = {
    getHandler: () => handler,
    switchToHttp: () => ({ getRequest: () => req, getResponse: () => res }),
  } as unknown as ExecutionContext;
  return { ctx, res, handler };
}

describe('RateLimitGuard', () => {
  const options: RateLimitOptions = {
    name: 'login',
    rules: [{ limit: 2, windowSeconds: 60, by: ['ip', 'email'] }],
  };
  let counts: Map<string, number>;
  let service: { hit: jest.Mock };
  let guard: RateLimitGuard;

  beforeEach(() => {
    counts = new Map();
    service = {
      hit: jest.fn((key: string) => {
        const c = (counts.get(key) ?? 0) + 1;
        counts.set(key, c);
        return Promise.resolve({ count: c, resetInSeconds: 42 });
      }),
    };
    const reflector = {
      get: (key: string) => (key === RATE_LIMIT_KEY ? options : undefined),
    } as unknown as Reflector;
    guard = new RateLimitGuard(
      reflector,
      service as unknown as RateLimitService,
    );
  });

  it('allows up to the limit and then returns 429 with Retry-After', async () => {
    const { ctx, res } = makeContext({ email: 'A@x.com' });
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    await expect(guard.canActivate(ctx)).rejects.toMatchObject({
      status: 429,
    });
    expect(res.setHeader).toHaveBeenCalledWith('Retry-After', '42');
  });

  it('normalizes the email so case does not bypass the limit', async () => {
    await guard.canActivate(makeContext({ email: 'a@x.com' }).ctx);
    await guard.canActivate(makeContext({ email: ' A@X.COM ' }).ctx);
    await expect(
      guard.canActivate(makeContext({ email: 'a@X.com' }).ctx),
    ).rejects.toBeInstanceOf(HttpException);
  });

  it('counts different IPs separately', async () => {
    await guard.canActivate(makeContext({ email: 'a@x.com' }, '1.1.1.1').ctx);
    await guard.canActivate(makeContext({ email: 'a@x.com' }, '1.1.1.1').ctx);
    await expect(
      guard.canActivate(makeContext({ email: 'a@x.com' }, '2.2.2.2').ctx),
    ).resolves.toBe(true);
  });

  it('does not store the raw email or IP in the key', async () => {
    await guard.canActivate(makeContext({ email: 'a@x.com' }).ctx);
    const [key] = service.hit.mock.calls[0] as [string];
    expect(key).toMatch(/^[0-9a-f]{64}$/);
  });

  it('fails open if the database is unavailable', async () => {
    service.hit.mockRejectedValueOnce(new Error('db down'));
    await expect(
      guard.canActivate(makeContext({ email: 'a@x.com' }).ctx),
    ).resolves.toBe(true);
  });
});
