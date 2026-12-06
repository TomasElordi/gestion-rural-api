import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import { Public } from '../../../common/decorators/public.decorator';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import type { JwtUser } from '../../../common/decorators/current-user.decorator';
import { RateLimit } from '../../../common/rate-limit/rate-limit.decorator';
import { RateLimitGuard } from '../../../common/rate-limit/rate-limit.guard';

import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { RefreshDto } from './dto/refresh.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';

import { RegisterUseCase } from '../application/use-cases/register.usecase';
import { LoginUseCase } from '../application/use-cases/login.usecase';
import { RefreshUseCase } from '../application/use-cases/refresh.usecase';
import { LogoutUseCase } from '../application/use-cases/logout.usecase';
import { ForgotPasswordUseCase } from '../application/use-cases/forgot-password.usecase';
import { ResetPasswordUseCase } from '../application/use-cases/reset-password.usecase';
import { GetMeUseCase } from '../application/use-cases/get-me.usecase';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly registerUC: RegisterUseCase,
    private readonly loginUC: LoginUseCase,
    private readonly refreshUC: RefreshUseCase,
    private readonly logoutUC: LogoutUseCase,
    private readonly forgotPasswordUC: ForgotPasswordUseCase,
    private readonly resetPasswordUC: ResetPasswordUseCase,
    private readonly getMeUC: GetMeUseCase,
  ) {}

  // ---------- PUBLIC ----------

  @Public()
  @Post('register')
  @UseGuards(RateLimitGuard)
  @RateLimit({
    name: 'register',
    rules: [{ limit: 5, windowSeconds: 60 * 60, by: ['ip'] }],
  })
  @ApiResponse({ status: 429, description: 'Too many attempts' })
  @ApiOperation({ summary: 'Register a new user and create organization' })
  @ApiResponse({ status: 201, description: 'User registered successfully' })
  @ApiBody({ type: RegisterDto })
  register(@Body() dto: RegisterDto) {
    return this.registerUC.execute(dto);
  }

  @Public()
  @Post('login')
  @UseGuards(RateLimitGuard)
  @RateLimit({
    name: 'login',
    rules: [
      { limit: 10, windowSeconds: 15 * 60, by: ['ip', 'email'] },
      { limit: 30, windowSeconds: 15 * 60, by: ['ip'] },
    ],
  })
  @ApiResponse({ status: 429, description: 'Too many attempts' })
  @ApiOperation({ summary: 'Login with email and password' })
  @ApiResponse({ status: 200, description: 'Login successful' })
  @ApiBody({ type: LoginDto })
  login(@Body() dto: LoginDto) {
    return this.loginUC.execute(dto);
  }

  @Public()
  @Post('refresh')
  @ApiOperation({ summary: 'Refresh access token using refresh token' })
  @ApiResponse({ status: 200, description: 'Token refreshed' })
  @ApiBody({ type: RefreshDto })
  refresh(@Body() dto: RefreshDto) {
    return this.refreshUC.execute(dto.refreshToken);
  }

  @Public()
  @Post('forgot-password')
  @UseGuards(RateLimitGuard)
  @RateLimit({
    name: 'forgot-password',
    rules: [
      { limit: 3, windowSeconds: 60 * 60, by: ['email'] },
      { limit: 10, windowSeconds: 60 * 60, by: ['ip'] },
    ],
  })
  @ApiResponse({ status: 429, description: 'Too many attempts' })
  @ApiOperation({ summary: 'Request password reset email' })
  @ApiResponse({
    status: 200,
    description: 'Password reset email sent if user exists',
  })
  @ApiBody({ type: ForgotPasswordDto })
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.forgotPasswordUC.execute(dto.email);
  }

  @Public()
  @Post('reset-password')
  @UseGuards(RateLimitGuard)
  @RateLimit({
    name: 'reset-password',
    rules: [{ limit: 10, windowSeconds: 15 * 60, by: ['ip'] }],
  })
  @ApiResponse({ status: 429, description: 'Too many attempts' })
  @ApiOperation({ summary: 'Reset password using token from email' })
  @ApiResponse({ status: 200, description: 'Password reset successful' })
  @ApiResponse({ status: 400, description: 'Invalid or expired token' })
  @ApiBody({ type: ResetPasswordDto })
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.resetPasswordUC.execute(dto.token, dto.newPassword);
  }

  // ---------- PROTECTED ----------

  @ApiBearerAuth('access-token')
  @Post('logout')
  @ApiOperation({ summary: 'Logout current user (invalidate refresh token)' })
  logout(@CurrentUser() user: JwtUser) {
    return this.logoutUC.execute(user.sub);
  }

  @ApiBearerAuth('access-token')
  @Get('me')
  @ApiOperation({ summary: 'Get current authenticated user' })
  me(@CurrentUser() user: JwtUser) {
    return this.getMeUC.execute(user);
  }
}
