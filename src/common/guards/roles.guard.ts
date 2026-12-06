import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { ROLES_KEY } from '../decorators/roles.decorator';
import type { MembershipRole } from '../auth/roles';
import type { JwtUser } from '../decorators/current-user.decorator';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const targets = [context.getHandler(), context.getClass()];

    const isPublic = this.reflector.getAllAndOverride<boolean>(
      IS_PUBLIC_KEY,
      targets,
    );
    if (isPublic) return true;

    const requiredRoles = this.reflector.getAllAndOverride<
      MembershipRole[] | undefined
    >(ROLES_KEY, targets);
    if (!requiredRoles || requiredRoles.length === 0) return true;

    const request = context.switchToHttp().getRequest<{ user?: JwtUser }>();
    const role = request.user?.role as MembershipRole | undefined;

    if (!role || !requiredRoles.includes(role)) {
      throw new ForbiddenException('Your role does not allow this operation');
    }
    return true;
  }
}
