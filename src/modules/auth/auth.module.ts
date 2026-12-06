import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './presentation/auth.controller';
import { PrismaUserRepository } from './infrastructure/repositories/prisma-user.repository';
import { PasswordService } from './application/services/password.service';
import { TokenService } from './application/services/token.service';
import { RegisterUseCase } from './application/use-cases/register.usecase';
import { LoginUseCase } from './application/use-cases/login.usecase';
import { RefreshUseCase } from './application/use-cases/refresh.usecase';
import { LogoutUseCase } from './application/use-cases/logout.usecase';
import { ForgotPasswordUseCase } from './application/use-cases/forgot-password.usecase';
import { ResetPasswordUseCase } from './application/use-cases/reset-password.usecase';
import { GetMeUseCase } from './application/use-cases/get-me.usecase';
import { JwtStrategy } from './infrastructure/strategies/jwt.strategy';
import { JwtRefreshStrategy } from './infrastructure/strategies/jwt-refresh.strategy';
import { UserRepository } from './domain/repositories/user.repository';
import { EmailModule } from '../email/email.module';

@Module({
  imports: [JwtModule.register({}), EmailModule],
  controllers: [AuthController],
  providers: [
    // repo binding
    { provide: UserRepository, useClass: PrismaUserRepository },

    // services
    PasswordService,
    TokenService,

    // usecases
    RegisterUseCase,
    LoginUseCase,
    RefreshUseCase,
    LogoutUseCase,
    ForgotPasswordUseCase,
    ResetPasswordUseCase,
    GetMeUseCase,

    // strategies
    JwtStrategy,
    JwtRefreshStrategy,
  ],
})
export class AuthModule {}
