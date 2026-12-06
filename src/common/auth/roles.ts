/**
 * Roles de Membership (espejo del enum MembershipRole de prisma/schema.prisma).
 */
export const MEMBERSHIP_ROLES = [
  'owner',
  'admin',
  'advisor',
  'operator',
  'viewer',
] as const;

export type MembershipRole = (typeof MEMBERSHIP_ROLES)[number];

/**
 * Política de permisos por tipo de recurso. `viewer` es solo lectura.
 *
 * - FARM_MANAGERS: estructura del establecimiento (crear/editar campos).
 * - PLANNERS: planificación del campo (potreros, aguadas).
 * - OPERATORS: operación diaria (rodeos, eventos de pastoreo).
 */
export const FARM_MANAGERS: MembershipRole[] = ['owner', 'admin'];
export const PLANNERS: MembershipRole[] = ['owner', 'admin', 'advisor'];
export const OPERATORS: MembershipRole[] = [
  'owner',
  'admin',
  'advisor',
  'operator',
];
