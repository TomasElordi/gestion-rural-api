import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import {
  RATE_LIMIT_KEY,
  RateLimitOptions,
  RateLimitRule,
} from './rate-limit.decorator';
import { RateLimitHit, RateLimitService } from './rate-limit.service';

@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly logger = new Logger(RateLimitGuard.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly rateLimit: RateLimitService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (process.env.RATE_LIMIT_DISABLED === 'true') return true;

    const options = this.reflector.get<RateLimitOptions | undefined>(
      RATE_LIMIT_KEY,
      context.getHandler(),
    );
    if (!options) return true;

    const req = context.switchToHttp().getRequest<Request>();
    const res = context.switchToHttp().getResponse<Response>();
    const ip = getClientIp(req);
    const email = getEmail(req);

    for (const rule of options.rules) {
      const raw = buildKey(options.name, rule, ip, email);
      if (!raw) continue; // p.ej. regla por email sin email en el body

      let hit: RateLimitHit;
      try {
        hit = await this.rateLimit.hit(
          RateLimitService.hashKey(raw),
          rule.windowSeconds,
        );
      } catch (err) {
        // Si falla la base no bloqueamos el login: el endpoint igual la necesita
        // y va a fallar solo si la base está caída de verdad.
        this.logger.error(`Rate limit check failed: ${String(err)}`);
        return true;
      }

      if (hit.count > rule.limit) {
        res.setHeader('Retry-After', String(hit.resetInSeconds));
        throw new HttpException(
          {
            statusCode: HttpStatus.TOO_MANY_REQUESTS,
            message: `Demasiados intentos. Probá de nuevo en ${formatWait(hit.resetInSeconds)}.`,
            retryAfter: hit.resetInSeconds,
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }
    return true;
  }
}

function buildKey(
  name: string,
  rule: RateLimitRule,
  ip: string,
  email: string | null,
): string | null {
  const parts: string[] = [name, String(rule.windowSeconds)];
  for (const part of rule.by) {
    if (part === 'ip') parts.push(`ip:${ip}`);
    if (part === 'email') {
      if (!email) return null;
      parts.push(`email:${email}`);
    }
  }
  return parts.join('|');
}

function getEmail(req: Request): string | null {
  const body = req.body as { email?: unknown } | undefined;
  const email = body?.email;
  if (typeof email !== 'string' || !email.trim()) return null;
  return email.trim().toLowerCase();
}

/**
 * En Vercel, x-real-ip / x-forwarded-for los pone la plataforma (pisa lo que
 * mande el cliente). Fuera de Vercel no confiamos en esos headers.
 */
export function getClientIp(req: Request): string {
  if (process.env.VERCEL || process.env.TRUST_PROXY === 'true') {
    const realIp = req.headers['x-real-ip'];
    if (typeof realIp === 'string' && realIp) return realIp.trim();
    const fwd = req.headers['x-forwarded-for'];
    const first = (Array.isArray(fwd) ? fwd[0] : fwd)?.split(',')[0]?.trim();
    if (first) return first;
  }
  return req.ip ?? req.socket?.remoteAddress ?? 'unknown';
}

function formatWait(seconds: number): string {
  if (seconds < 60) return `${seconds} segundos`;
  const minutes = Math.ceil(seconds / 60);
  return minutes === 1 ? '1 minuto' : `${minutes} minutos`;
}
