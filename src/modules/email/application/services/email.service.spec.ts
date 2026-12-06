import { ConfigService } from '@nestjs/config';
import { EmailService } from './email.service';
import { EmailMessage, EmailSender } from '../../domain/email-sender';

class FakeSender extends EmailSender {
  sent: EmailMessage[] = [];
  send(message: EmailMessage): Promise<void> {
    this.sent.push(message);
    return Promise.resolve();
  }
}

describe('EmailService', () => {
  it('arma el link de reset con FRONTEND_URL y el TTL', async () => {
    const sender = new FakeSender();
    const service = new EmailService(
      sender,
      new ConfigService({ FRONTEND_URL: 'https://app.example.com/' }),
    );

    await service.sendPasswordResetEmail('a@b.com', 'abc123', 60 * 60 * 1000);

    const [msg] = sender.sent;
    const url = 'https://app.example.com/reset-password?token=abc123';
    expect(msg.to).toBe('a@b.com');
    expect(msg.html).toContain(url);
    expect(msg.text).toContain(url);
    expect(msg.text).toContain('1 hora');
  });

  it('usa localhost:3001 por defecto', () => {
    const service = new EmailService(new FakeSender(), new ConfigService({}));
    expect(service.buildPasswordResetUrl('t')).toBe(
      'http://localhost:3001/reset-password?token=t',
    );
  });
});
