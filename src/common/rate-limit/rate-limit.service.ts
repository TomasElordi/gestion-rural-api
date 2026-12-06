import { Injectable, Logger } from '@nestjs/common';
import { createHash } from 'crypto';
import { PrismaService } from '@prisma/prisma.service';

export interface RateLimitHit {
  count: number;
  /** Segundos hasta que se reinicia la ventana. */
  resetInSeconds: number;
}

/**
 * Contador de ventana fija guardado en Postgres.
 * En Vercel cada invocación puede caer en otra instancia, así que un
 * contador en memoria no sirve: la base es el estado compartido.
 */
@Injectable()
export class RateLimitService {
  private readonly logger = new Logger(RateLimitService.name);

  constructor(private readonly prisma: PrismaService) {}

  static hashKey(raw: string): string {
    return createHash('sha256').update(raw).digest('hex');
  }

  async hit(key: string, windowSeconds: number): Promise<RateLimitHit> {
    // Un solo UPSERT atómico: suma 1 o reinicia la ventana si ya venció.
    const rows = await this.prisma.$queryRaw<
      { count: number; reset_in: number }[]
    >`
      INSERT INTO auth_rate_limits (key, count, window_start)
      VALUES (${key}, 1, now())
      ON CONFLICT (key) DO UPDATE SET
        count = CASE
          WHEN auth_rate_limits.window_start <= now() - make_interval(secs => ${windowSeconds})
          THEN 1 ELSE auth_rate_limits.count + 1 END,
        window_start = CASE
          WHEN auth_rate_limits.window_start <= now() - make_interval(secs => ${windowSeconds})
          THEN now() ELSE auth_rate_limits.window_start END
      RETURNING
        count,
        LEAST(
          ${windowSeconds},
          GREATEST(1, CEIL(EXTRACT(EPOCH FROM (window_start + make_interval(secs => ${windowSeconds}) - now()))))
        )::int AS reset_in
    `;

    this.maybeCleanup();
    return { count: rows[0].count, resetInSeconds: rows[0].reset_in };
  }

  /** De vez en cuando borra contadores viejos para que la tabla no crezca. */
  private maybeCleanup() {
    if (Math.random() > 0.01) return;
    this.prisma.$executeRaw`
      DELETE FROM auth_rate_limits WHERE window_start < now() - interval '1 day'
    `.catch((err: unknown) =>
      this.logger.warn(`Rate limit cleanup failed: ${String(err)}`),
    );
  }
}
