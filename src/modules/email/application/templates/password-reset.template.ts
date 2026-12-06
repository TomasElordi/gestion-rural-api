import { EmailMessage } from '../../domain/email-sender';
import { formatDuration, renderLayout } from './layout';

export function passwordResetEmail(
  to: string,
  resetUrl: string,
  expiresInMs: number,
): EmailMessage {
  const expiresIn = formatDuration(expiresInMs);
  const subject = 'Recuperación de contraseña - Gestión Rural';

  const html = renderLayout(
    'Recuperación de contraseña',
    `<p>Hola,</p>
        <p>Recibimos una solicitud para restablecer tu contraseña en Gestión Rural.</p>
        <p>Hacé clic en el siguiente botón para crear una nueva contraseña:</p>
        <p style="text-align:center;">
          <a href="${resetUrl}" style="display:inline-block;padding:12px 30px;background-color:#4CAF50;color:#fff;text-decoration:none;border-radius:5px;">Restablecer contraseña</a>
        </p>
        <p>O copiá y pegá este enlace en tu navegador:</p>
        <p style="word-break:break-all;color:#666;">${resetUrl}</p>
        <p><strong>Este enlace expira en ${expiresIn}.</strong></p>
        <p>Si no pediste restablecer tu contraseña, podés ignorar este correo.</p>`,
  );

  const text = [
    'Recibimos una solicitud para restablecer tu contraseña en Gestión Rural.',
    '',
    `Abrí este enlace para crear una nueva contraseña: ${resetUrl}`,
    '',
    `El enlace expira en ${expiresIn}.`,
    'Si no pediste restablecer tu contraseña, podés ignorar este correo.',
  ].join('\n');

  return { to, subject, html, text };
}
