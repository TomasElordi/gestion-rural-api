import { EmailMessage } from '../../domain/email-sender';
import { renderLayout } from './layout';

export function passwordChangedEmail(to: string): EmailMessage {
  const subject = 'Tu contraseña fue cambiada - Gestión Rural';

  const html = renderLayout(
    'Contraseña actualizada',
    `<p>Hola,</p>
        <p>Te avisamos que la contraseña de tu cuenta de Gestión Rural se cambió correctamente.</p>
        <p>Por seguridad cerramos tus sesiones abiertas, así que vas a tener que volver a iniciar sesión.</p>
        <p><strong>Si no fuiste vos</strong>, pedí un nuevo restablecimiento de contraseña cuanto antes.</p>`,
  );

  const text = [
    'La contraseña de tu cuenta de Gestión Rural se cambió correctamente.',
    'Por seguridad cerramos tus sesiones abiertas.',
    'Si no fuiste vos, pedí un nuevo restablecimiento de contraseña cuanto antes.',
  ].join('\n');

  return { to, subject, html, text };
}
