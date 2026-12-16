import { createHmac, randomBytes } from 'node:crypto';
import { isIP } from 'node:net';
import type { APIRoute } from 'astro';
import nodemailer, { type SMTPTransportOptions } from 'nodemailer';
import { site } from '../../content/site';
import { contactEmailPattern, contactLimits } from '../../lib/contact';

export const prerender = false;

const requestLimit = 16 * 1024;
const attemptWindow = 10 * 60 * 1000;
const duplicateWindow = 5 * 60 * 1000;
const processKey = randomBytes(32);
const attempts = new Map<string, { count: number; expires: number }>();
const deliveries = new Map<string, number>();

function fingerprint(value: string) {
  return createHmac('sha256', processKey).update(value).digest('hex');
}

function result(status: number, message: string, retryAfter?: number) {
  const headers = new Headers({
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  if (retryAfter !== undefined) headers.set('Retry-After', String(retryAfter));

  return Response.json({ ok: status === 200, message }, { status, headers });
}

function isAllowedOrigin(request: Request) {
  const fetchSite = request.headers.get('sec-fetch-site');
  if (fetchSite === 'cross-site') return false;
  // Browsers attest to this before Astro normalizes unconfigured hosts to localhost.
  if (fetchSite === 'same-origin') return true;

  const origin = request.headers.get('origin');
  return origin === null ||
    origin === new URL(request.url).origin ||
    origin === new URL(site.url).origin;
}

async function readPayload(request: Request) {
  if (Number(request.headers.get('content-length')) > requestLimit) return 413;

  const reader = request.body?.getReader();
  if (!reader) return 400;

  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0;
  let body = '';

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      bytes += value.byteLength;
      if (bytes > requestLimit) {
        await reader.cancel();
        return 413;
      }

      body += decoder.decode(value, { stream: true });
    }

    const data: unknown = JSON.parse(body + decoder.decode());
    if (typeof data !== 'object' || data === null || Array.isArray(data)) return 400;
    return data as Record<string, unknown>;
  } catch {
    return 400;
  } finally {
    reader.releaseLock();
  }
}

function readContact(data: Record<string, unknown>) {
  if (data.website !== undefined && data.website !== '') return null;

  const { nombre, correo, proyecto } = data;
  if (typeof nombre !== 'string' || typeof correo !== 'string' || typeof proyecto !== 'string') {
    return null;
  }

  const name = nombre.trim();
  const email = correo.trim();
  const message = proyecto.trim();

  if (!name || name.length > contactLimits.nombre || /[\r\n\0]/.test(name)) return null;
  if (email.length > contactLimits.correo || !contactEmailPattern.test(email)) return null;
  if (!message || message.length > contactLimits.proyecto || message.includes('\0')) return null;

  return { name, email, message };
}

function getTransportSettings() {
  const host = process.env.SMTP_HOST?.trim();
  const from = process.env.SMTP_FROM?.trim();
  const port = Number(process.env.SMTP_PORT || '587');
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASSWORD;

  if (!host || !from || !contactEmailPattern.test(from)) return null;
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
  if (Boolean(user) !== Boolean(pass)) return null;

  const transport: SMTPTransportOptions = {
    host,
    port,
    secure: port === 465,
    requireTLS: port !== 465,
    auth: user && pass ? { user, pass } : undefined,
    connectionTimeout: 5000,
    greetingTimeout: 7000,
    socketTimeout: 15000,
  };

  return { from, transport };
}

function getRetryAfter(address: string, now: number) {
  for (const [key, entry] of attempts) {
    if (entry.expires <= now) attempts.delete(key);
  }

  const key = fingerprint(address);
  const entry = attempts.get(key);
  if (entry) {
    if (entry.count >= 6) return Math.ceil((entry.expires - now) / 1000);
    entry.count += 1;
  } else {
    if (attempts.size >= 2048) return 60;
    attempts.set(key, { count: 1, expires: now + attemptWindow });
  }

  return 0;
}

export const POST: APIRoute = async (context) => {
  const { request } = context;
  if (!isAllowedOrigin(request)) return result(403, 'No se ha podido verificar el origen de la solicitud.');
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return result(415, 'El formato del mensaje no es válido.');
  }

  const payload = await readPayload(request);
  if (payload === 413) return result(413, 'El mensaje es demasiado largo.');
  if (payload === 400) return result(400, 'No se ha podido leer el mensaje.');

  const contact = readContact(payload);
  if (!contact) return result(400, 'Revisa tu nombre, correo electrónico y descripción antes de enviar.');

  const smtp = getTransportSettings();
  if (!smtp) return result(503, 'El envío desde el formulario aún no está disponible. Puedes escribirnos directamente por correo.');

  const { name, email, message } = contact;
  const now = Date.now();
  const deliveryKey = fingerprint(JSON.stringify([name, email, message]));
  for (const [key, expires] of deliveries) {
    if (expires <= now) deliveries.delete(key);
  }

  const delivery = deliveries.get(deliveryKey);
  if (delivery === Infinity) return result(409, 'Este mensaje ya se está enviando. Espera unos segundos.', 10);
  if (delivery !== undefined) return result(409, 'Este mensaje ya se ha enviado.');
  if (deliveries.size >= 512) return result(503, 'El formulario está ocupado. Inténtalo de nuevo en unos minutos.', 60);

  const forwardedIp = request.headers.get('x-real-ip') ?? '';
  const trustProxy = process.env.CONTACT_TRUST_PROXY === 'true';
  const address = trustProxy && isIP(forwardedIp) ? forwardedIp : context.clientAddress;
  const retryAfter = getRetryAfter(address, now);
  if (retryAfter > 0) return result(429, 'Se han realizado demasiados intentos. Espera unos minutos o escríbenos por correo.', retryAfter);

  deliveries.set(deliveryKey, Infinity);
  try {
    const transport = nodemailer.createTransport(smtp.transport);
    const receipt = await transport.sendMail({
      from: smtp.from,
      to: site.email,
      replyTo: { name, address: email },
      subject: 'Nuevo mensaje desde dakude.es',
      text: `Nombre: ${name}\nCorreo electrónico: ${email}\n\n${message}`,
    });

    if (!receipt.accepted.includes(site.email)) {
      deliveries.delete(deliveryKey);
      return result(502, 'El servidor de correo no ha aceptado el mensaje. Inténtalo de nuevo o escríbenos por correo.');
    }

    deliveries.set(deliveryKey, Date.now() + duplicateWindow);
    return result(200, 'Tu mensaje se ha enviado. Gracias por escribirnos.');
  } catch {
    deliveries.delete(deliveryKey);
    return result(502, 'No hemos podido confirmar el envío. Inténtalo de nuevo o escríbenos por correo.');
  }
};
