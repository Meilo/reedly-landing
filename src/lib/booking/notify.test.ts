import { describe, it, expect, vi, afterEach } from 'vitest';
import { buildTeamEmail, sendTeamNotification, type TeamEmail } from './notify';
import { parseDsn, redact, reportAlert } from '@/lib/alert';

const email: TeamEmail = {
  from: 'Reedly Booking <noreply@example.test>',
  to: ['team@example.test'],
  reply_to: 'visitor@example.test',
  subject: 'subject',
  html: '<p>body</p>',
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('sendTeamNotification', () => {
  it('reports success when the provider accepts the email', async () => {
    const send = vi.fn().mockResolvedValue({ error: null });
    expect(await sendTeamNotification(email, send)).toEqual({ ok: true });
    expect(send).toHaveBeenCalledWith(email);
  });

  it('reports a provider error that the SDK returns instead of throwing', async () => {
    const send = vi.fn().mockResolvedValue({
      error: { name: 'invalid_api_key', message: 'API key is invalid' },
    });
    expect(await sendTeamNotification(email, send)).toEqual({
      ok: false,
      reason: 'provider_error',
      errorName: 'invalid_api_key',
      errorMessage: 'API key is invalid',
    });
  });

  it('reports a missing API key instead of returning silently', async () => {
    expect(await sendTeamNotification(email, null)).toEqual({ ok: false, reason: 'missing_api_key' });
  });

  it('never throws when the provider call rejects', async () => {
    const send = vi.fn().mockRejectedValue(new TypeError('fetch failed'));
    expect(await sendTeamNotification(email, send)).toEqual({
      ok: false,
      reason: 'exception',
      errorName: 'TypeError',
      errorMessage: 'fetch failed',
    });
  });

  it('gives up after the timeout so the visitor is not kept waiting', async () => {
    const send = vi.fn().mockReturnValue(new Promise(() => {}));
    expect(await sendTeamNotification(email, send, 10)).toEqual({ ok: false, reason: 'timeout' });
  });

  it('redacts keys and addresses from provider messages', async () => {
    const send = vi.fn().mockResolvedValue({
      error: { name: 'validation_error', message: 'key re_abcdefgh12345678 rejected for a@b.test' },
    });
    const result = await sendTeamNotification(email, send);
    expect(result).toMatchObject({ errorMessage: 'key [redacted-key] rejected for [redacted-email]' });
  });
});

describe('buildTeamEmail', () => {
  it('escapes visitor input in the HTML body', () => {
    const built = buildTeamEmail(
      {
        name: '<img src=x onerror=alert(1)>',
        email: 'visitor@example.test',
        when: 'lundi',
        meetLink: 'https://meet.example.test/abc',
        note: '<script>x</script>',
      },
      'noreply@example.test',
      'team@example.test',
    );
    expect(built.html).not.toContain('<img');
    expect(built.html).not.toContain('<script>');
    expect(built.html).toContain('&lt;script&gt;');
    expect(built.reply_to).toBe('visitor@example.test');
  });
});

describe('alert helpers', () => {
  it('redacts key-shaped strings and emails', () => {
    expect(redact('re_1234567890abcdef and x@y.test')).toBe('[redacted-key] and [redacted-email]');
  });

  it('parses a DSN into its envelope endpoint', () => {
    expect(parseDsn('https://abc123@o1.ingest.example.test/42')).toEqual({
      publicKey: 'abc123',
      envelopeUrl: 'https://o1.ingest.example.test/api/42/envelope/',
    });
    expect(parseDsn('not a dsn')).toBeNull();
  });

  it('logs a structured line and posts to Sentry when a DSN is set', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await reportAlert('booking_internal_email_failed', { reason: 'provider_error' }, 'https://abc123@o1.ingest.example.test/42');
    expect(log.mock.calls[0][0]).toContain('"event":"booking_internal_email_failed"');
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0][0]).toBe('https://o1.ingest.example.test/api/42/envelope/');
  });

  it('logs only when no DSN is set, and never throws if Sentry is down', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const fetchMock = vi.fn().mockRejectedValue(new Error('down'));
    vi.stubGlobal('fetch', fetchMock);
    await reportAlert('booking_internal_email_failed', { reason: 'timeout' }, undefined);
    expect(fetchMock).not.toHaveBeenCalled();
    await expect(
      reportAlert('booking_internal_email_failed', { reason: 'timeout' }, 'https://abc123@o1.ingest.example.test/42'),
    ).resolves.toBeUndefined();
    expect(log).toHaveBeenCalled();
  });
});
