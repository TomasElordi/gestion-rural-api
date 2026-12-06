export function renderLayout(title: string, bodyHtml: string): string {
  const year = new Date().getFullYear();
  return `<!DOCTYPE html>
<html lang="es">
  <head>
    <meta charset="utf-8">
    <title>${title}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#f4f4f4;font-family:Arial,sans-serif;line-height:1.6;color:#333;">
    <div style="max-width:600px;margin:0 auto;padding:20px;">
      <div style="background-color:#4CAF50;color:#fff;padding:20px;text-align:center;border-radius:5px 5px 0 0;">
        <h1 style="margin:0;font-size:22px;">${title}</h1>
      </div>
      <div style="background-color:#fff;padding:30px;border-radius:0 0 5px 5px;">
        ${bodyHtml}
      </div>
      <div style="margin-top:20px;font-size:12px;color:#666;text-align:center;">
        <p>Este es un correo automático, por favor no respondas a este mensaje.</p>
        <p>&copy; ${year} Gestión Rural</p>
      </div>
    </div>
  </body>
</html>`;
}

export function formatDuration(ms: number): string {
  const minutes = Math.round(ms / 60000);
  if (minutes < 60) return `${minutes} minuto${minutes === 1 ? '' : 's'}`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hora${hours === 1 ? '' : 's'}`;
  const days = Math.round(hours / 24);
  return `${days} día${days === 1 ? '' : 's'}`;
}
