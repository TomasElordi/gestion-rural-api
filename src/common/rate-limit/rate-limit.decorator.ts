import { SetMetadata } from '@nestjs/common';

export type RateLimitKeyPart = 'ip' | 'email';

export interface RateLimitRule {
  /** Máximo de pedidos dentro de la ventana. */
  limit: number;
  /** Duración de la ventana, en segundos. */
  windowSeconds: number;
  /** Qué identifica al cliente: IP, email del body o ambos. */
  by: RateLimitKeyPart[];
}

export interface RateLimitOptions {
  /** Nombre del endpoint, separa los contadores entre rutas. */
  name: string;
  rules: RateLimitRule[];
}

export const RATE_LIMIT_KEY = 'rateLimit';

export const RateLimit = (options: RateLimitOptions) =>
  SetMetadata(RATE_LIMIT_KEY, options);
