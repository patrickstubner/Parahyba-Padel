import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from '@rstest/core';
import { SECURITY_HEADERS } from '../../functions/lib/headers.ts';

describe('security headers', () => {
  it('ships a strict Pages _headers policy without unsafe-eval or third-party origins', () => {
    const headersFile = readFileSync(join(process.cwd(), 'public/_headers'), 'utf8');
    expect(headersFile).toContain('Content-Security-Policy:');
    expect(headersFile).toContain("script-src 'self'");
    expect(headersFile).toContain("frame-ancestors 'none'");
    expect(headersFile).not.toContain('unsafe-eval');
    expect(headersFile).not.toContain('unsafe-inline');
    expect(headersFile).toContain('X-Content-Type-Options: nosniff');
    expect(headersFile).toContain('Referrer-Policy: no-referrer');
    expect(headersFile).toContain('X-Frame-Options: DENY');
    expect(headersFile).toContain('Permissions-Policy:');
    expect(SECURITY_HEADERS['Content-Security-Policy']).not.toContain('unsafe-eval');
  });

  it('keeps index.html free of inline scripts', () => {
    const html = readFileSync(join(process.cwd(), 'index.html'), 'utf8');
    expect(html).not.toMatch(/<script(?![^>]*src=)/i);
    expect(html).not.toContain(`java${'script:'}`);
  });
});
