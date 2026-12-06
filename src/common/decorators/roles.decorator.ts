import { SetMetadata } from '@nestjs/common';
import type { MembershipRole } from '../auth/roles';

export const ROLES_KEY = 'roles';

/**
 * Restringe un endpoint a los roles de Membership indicados.
 * Sin este decorator el endpoint queda abierto a cualquier usuario autenticado.
 */
export const Roles = (...roles: MembershipRole[]) =>
  SetMetadata(ROLES_KEY, roles);
