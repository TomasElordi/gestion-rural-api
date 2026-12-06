import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from './roles.guard';
import { Roles } from '../decorators/roles.decorator';
import { Public } from '../decorators/public.decorator';
import {
  FARM_MANAGERS,
  MEMBERSHIP_ROLES,
  OPERATORS,
  PLANNERS,
} from '../auth/roles';
import type { MembershipRole } from '../auth/roles';

class TestController {
  open() {}

  @Roles('owner', 'admin')
  adminsOnly() {}

  @Public()
  @Roles('owner')
  publicEndpoint() {}

  @Roles()
  emptyRoles() {}
}

@Roles('owner')
class OwnerOnlyController {
  inherited() {}

  @Roles('viewer')
  overridden() {}
}

function contextFor(
  controller: new () => object,
  handler: string,
  user?: { role?: string },
): ExecutionContext {
  return {
    getHandler: () =>
      (controller.prototype as Record<string, () => void>)[handler],
    getClass: () => controller,
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
}

describe('RolesGuard', () => {
  const guard = new RolesGuard(new Reflector());

  it('allows any authenticated user when no @Roles is set', () => {
    expect(
      guard.canActivate(contextFor(TestController, 'open', { role: 'viewer' })),
    ).toBe(true);
  });

  it('allows a user whose role is in the list', () => {
    expect(
      guard.canActivate(
        contextFor(TestController, 'adminsOnly', { role: 'admin' }),
      ),
    ).toBe(true);
  });

  it('rejects a user whose role is not in the list', () => {
    expect(() =>
      guard.canActivate(
        contextFor(TestController, 'adminsOnly', { role: 'viewer' }),
      ),
    ).toThrow(ForbiddenException);
  });

  it('rejects a user without role (no membership in the token)', () => {
    expect(() =>
      guard.canActivate(contextFor(TestController, 'adminsOnly', {})),
    ).toThrow(ForbiddenException);
  });

  it('rejects when there is no user on the request', () => {
    expect(() =>
      guard.canActivate(contextFor(TestController, 'adminsOnly')),
    ).toThrow(ForbiddenException);
  });

  it('skips the check on @Public endpoints', () => {
    expect(
      guard.canActivate(contextFor(TestController, 'publicEndpoint')),
    ).toBe(true);
  });

  it('treats an empty @Roles() as unrestricted', () => {
    expect(
      guard.canActivate(
        contextFor(TestController, 'emptyRoles', { role: 'viewer' }),
      ),
    ).toBe(true);
  });

  it('applies class-level @Roles to handlers without their own', () => {
    expect(() =>
      guard.canActivate(
        contextFor(OwnerOnlyController, 'inherited', { role: 'admin' }),
      ),
    ).toThrow(ForbiddenException);
    expect(
      guard.canActivate(
        contextFor(OwnerOnlyController, 'inherited', { role: 'owner' }),
      ),
    ).toBe(true);
  });

  it('lets handler-level @Roles override class-level', () => {
    expect(
      guard.canActivate(
        contextFor(OwnerOnlyController, 'overridden', { role: 'viewer' }),
      ),
    ).toBe(true);
  });
});

describe('role policy', () => {
  it.each([[FARM_MANAGERS], [PLANNERS], [OPERATORS]])(
    'never grants write access to viewer',
    (roles: MembershipRole[]) => {
      expect(roles).not.toContain('viewer');
    },
  );

  it('only uses known membership roles', () => {
    for (const role of [...FARM_MANAGERS, ...PLANNERS, ...OPERATORS]) {
      expect(MEMBERSHIP_ROLES).toContain(role);
    }
  });
});
