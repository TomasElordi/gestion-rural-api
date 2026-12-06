import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EmailSender } from '../../domain/email-sender';
import { passwordResetEmail } from '../templates/password-reset.template';
import { passwordChangedEmail } from '../templates/password-changed.template';

@Injectable()
export class EmailService {
  private readonly frontendUrl: string;

  constructor(
    private readonly sender: EmailSender,
    configService: ConfigService,
  ) {
    this.frontendUrl = configService
      .get<string>('FRONTEND_URL', 'http://localhost:3001')
      .replace(/\/+$/, '');
  }

  buildPasswordResetUrl(token: string): string {
    return `${this.frontendUrl}/reset-password?token=${encodeURIComponent(token)}`;
  }

  async sendPasswordResetEmail(
    email: string,
    token: string,
    expiresInMs: number,
  ): Promise<void> {
    await this.sender.send(
      passwordResetEmail(email, this.buildPasswordResetUrl(token), expiresInMs),
    );
  }

  async sendPasswordChangedNotification(email: string): Promise<void> {
    await this.sender.send(passwordChangedEmail(email));
  }
}
