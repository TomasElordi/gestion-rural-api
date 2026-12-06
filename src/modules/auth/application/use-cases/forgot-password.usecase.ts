import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomBytes } from 'crypto';
import { UserRepository } from '../../domain/repositories/user.repository';
import { EmailService } from '../../../email/application/services/email.service';

@Injectable()
export class ForgotPasswordUseCase {
  private readonly logger = new Logger(ForgotPasswordUseCase.name);
  private readonly resetTokenTTL: number;

  constructor(
    private readonly userRepository: UserRepository,
    private readonly emailService: EmailService,
    private readonly configService: ConfigService,
  ) {
    // Default: 1 hour (3600000 ms)
    const ttlString = this.configService.get<string>(
      'PASSWORD_RESET_TTL',
      '1h',
    );
    this.resetTokenTTL = this.parseTTL(ttlString);
  }

  async execute(email: string): Promise<{ message: string }> {
    try {
      // Buscar usuario por email
      const user = await this.userRepository.findByEmail(email);

      // Si el usuario existe, generar token y enviar email
      if (user) {
        // Generar token seguro (32 bytes = 64 caracteres hex)
        const resetToken = randomBytes(32).toString('hex');

        // Calcular fecha de expiración
        const expiry = new Date(Date.now() + this.resetTokenTTL);

        // Guardar token en la base de datos
        await this.userRepository.setResetToken(user.id, resetToken, expiry);

        // Enviar email con el link de reset
        await this.emailService.sendPasswordResetEmail(
          user.email,
          resetToken,
          this.resetTokenTTL,
        );

        this.logger.log(`Password reset requested for user: ${user.id}`);
      } else {
        // Por seguridad, no revelamos si el email existe o no
        this.logger.log(
          `Password reset requested for non-existent email: ${email}`,
        );
      }
    } catch (error) {
      // Log del error pero no lo revelamos al usuario
      this.logger.error(
        `Error in forgot password process for ${email}:`,
        error,
      );
    }

    // Siempre retornamos el mismo mensaje por seguridad
    return {
      message:
        'Si el correo existe en nuestro sistema, recibirás un enlace para restablecer tu contraseña.',
    };
  }

  private parseTTL(ttl: string): number {
    const match = ttl.match(/^(\d+)([smhd])$/);
    if (!match) {
      this.logger.warn(
        `Invalid PASSWORD_RESET_TTL format: ${ttl}. Using default 1h.`,
      );
      return 3600000; // 1 hour
    }

    const value = parseInt(match[1], 10);
    const unit = match[2];

    switch (unit) {
      case 's':
        return value * 1000;
      case 'm':
        return value * 60 * 1000;
      case 'h':
        return value * 60 * 60 * 1000;
      case 'd':
        return value * 24 * 60 * 60 * 1000;
      default:
        return 3600000; // 1 hour
    }
  }
}
