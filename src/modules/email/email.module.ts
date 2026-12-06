import { Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EmailSender } from './domain/email-sender';
import { ResendEmailSender } from './infrastructure/resend-email.sender';
import { LogEmailSender } from './infrastructure/log-email.sender';
import { EmailService } from './application/services/email.service';

@Module({
  providers: [
    {
      provide: EmailSender,
      inject: [ConfigService],
      useFactory: (config: ConfigService): EmailSender => {
        const logger = new Logger('EmailModule');
        const apiKey = config.get<string>('RESEND_API_KEY');
        const isProduction = config.get<string>('NODE_ENV') === 'production';

        if (apiKey) {
          const from = config.get<string>(
            'EMAIL_FROM',
            'Gestión Rural <onboarding@resend.dev>',
          );
          return new ResendEmailSender(apiKey, from);
        }

        if (isProduction) {
          logger.warn(
            'RESEND_API_KEY no está configurada: los emails no se enviarán.',
          );
        } else {
          logger.log(
            'RESEND_API_KEY no está configurada: los emails se escribirán en el log.',
          );
        }
        return new LogEmailSender(!isProduction);
      },
    },
    EmailService,
  ],
  exports: [EmailService],
})
export class EmailModule {}
