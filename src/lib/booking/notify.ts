/**
 * Internal "demo booked" email. Best-effort by design: the calendar event and
 * the visitor's invitation are the booking; this email only tells the team.
 * sendTeamNotification never throws and always says what happened, so the
 * caller can raise an alert instead of failing silently.
 */
import { redact } from '@/lib/alert';

export interface TeamNotification {
  name: string;
  email: string;
  when: string;
  meetLink: string;
  role?: string;
  teamSize?: string;
  sector?: string;
  note?: string;
}

export interface TeamEmail {
  from: string;
  to: string[];
  reply_to: string;
  subject: string;
  html: string;
}

/** The provider call. Resend's SDK resolves with `{ error }` instead of throwing. */
export type SendEmail = (
  email: TeamEmail,
) => Promise<{ error: { name?: string; message?: string } | null }>;

export type NotifyResult =
  | { ok: true }
  | {
      ok: false;
      reason: 'missing_api_key' | 'provider_error' | 'timeout' | 'exception';
      errorName?: string;
      errorMessage?: string;
    };

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildTeamEmail(n: TeamNotification, from: string, to: string): TeamEmail {
  const e = escapeHtml;
  return {
    from: `Reedly Booking <${from}>`,
    to: [to],
    reply_to: n.email,
    subject: `[Reedly] Démo réservée, ${n.name.replace(/[\r\n]+/g, ' ')}`,
    html: `<div style="font-family:sans-serif">
        <h2 style="color:#16a34a">Nouveau créneau réservé</h2>
        <p><b>${e(n.name)}</b> (${e(n.email)})</p>
        <p>Quand : ${e(n.when)} (heure de Paris)</p>
        <p>Poste : ${e(n.role ?? '')} · Équipe : ${e(n.teamSize ?? '')} · Secteur : ${e(n.sector ?? '')}</p>
        ${n.note ? `<p>Note : ${e(n.note)}</p>` : ''}
        <p>Meet : <a href="${e(n.meetLink)}">${e(n.meetLink)}</a></p>
      </div>`,
  };
}

const TIMEOUT = Symbol('timeout');

export async function sendTeamNotification(
  email: TeamEmail,
  send: SendEmail | null,
  timeoutMs = 5000,
): Promise<NotifyResult> {
  if (!send) return { ok: false, reason: 'missing_api_key' };
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const outcome = await Promise.race([
      send(email),
      new Promise<typeof TIMEOUT>((resolve) => {
        timer = setTimeout(() => resolve(TIMEOUT), timeoutMs);
      }),
    ]);
    if (outcome === TIMEOUT) return { ok: false, reason: 'timeout' };
    if (outcome.error) {
      return {
        ok: false,
        reason: 'provider_error',
        errorName: outcome.error.name,
        errorMessage: redact(outcome.error.message ?? ''),
      };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      reason: 'exception',
      errorName: err instanceof Error ? err.name : 'unknown',
      errorMessage: redact(err instanceof Error ? err.message : String(err)),
    };
  } finally {
    clearTimeout(timer);
  }
}
