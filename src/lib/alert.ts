/**
 * Operational alerts for server endpoints.
 * Always writes one structured error line (visible in the Vercel runtime logs);
 * also sends the event to Sentry when SENTRY_DSN is set.
 * Callers pass operational fields only: no secrets, no visitor data.
 */

export type AlertFields = Record<string, string | number | boolean | undefined>;

const SECRET_PATTERN = /\b(?:re|sk|pk|rk)_[A-Za-z0-9_-]{8,}/g;
const EMAIL_PATTERN = /[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+/g;

/** Strips anything shaped like an API key or an email address from free text. */
export function redact(text: string): string {
  return text.replace(SECRET_PATTERN, '[redacted-key]').replace(EMAIL_PATTERN, '[redacted-email]');
}

interface ParsedDsn {
  publicKey: string;
  envelopeUrl: string;
}

export function parseDsn(dsn: string): ParsedDsn | null {
  try {
    const url = new URL(dsn);
    const projectId = url.pathname.replace(/^\/+|\/+$/g, '');
    if (!url.username || !projectId || !/^https?:$/.test(url.protocol)) return null;
    return {
      publicKey: url.username,
      envelopeUrl: `${url.protocol}//${url.host}/api/${projectId}/envelope/`,
    };
  } catch {
    return null;
  }
}

async function sendToSentry(dsn: string, event: string, fields: AlertFields): Promise<void> {
  const parsed = parseDsn(dsn);
  if (!parsed) return;
  const eventId = crypto.randomUUID().replace(/-/g, '');
  const sentAt = new Date().toISOString();
  const body = [
    JSON.stringify({ event_id: eventId, sent_at: sentAt }),
    JSON.stringify({ type: 'event' }),
    JSON.stringify({
      event_id: eventId,
      timestamp: sentAt,
      platform: 'node',
      level: 'error',
      logger: 'reedly-landing',
      environment: process.env.VERCEL_ENV ?? 'development',
      message: event,
      fingerprint: [event, String(fields.reason ?? '')],
      tags: { event, reason: String(fields.reason ?? 'unknown') },
      extra: fields,
    }),
  ].join('\n');
  await fetch(parsed.envelopeUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-sentry-envelope',
      'X-Sentry-Auth': `Sentry sentry_version=7, sentry_key=${parsed.publicKey}, sentry_client=reedly-landing/1.0`,
    },
    body,
    signal: AbortSignal.timeout(2000),
  });
}

/** Never throws: an alerting failure must not break the request that raised it. */
export async function reportAlert(
  event: string,
  fields: AlertFields,
  dsn: string | undefined = import.meta.env.SENTRY_DSN,
): Promise<void> {
  console.error(`[alert] ${JSON.stringify({ event, ...fields })}`);
  if (!dsn) return;
  try {
    await sendToSentry(dsn, event, fields);
  } catch {
    console.error(`[alert] ${JSON.stringify({ event: 'alert_delivery_failed', source: event })}`);
  }
}
