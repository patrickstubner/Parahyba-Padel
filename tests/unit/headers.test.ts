import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from '@rstest/core';
import { SECURITY_HEADERS } from '../../functions/lib/headers.ts';

describe('security headers', () => {
  it('ships a strict Pages _headers policy without unsafe-eval or third-party origins', () => {
    const headersFile = readFileSync(join(process.cwd(), 'public/_headers'), 'utf8');
    const csp = SECURITY_HEADERS['Content-Security-Policy'] ?? '';
    expect(headersFile).toContain('Content-Security-Policy:');
    expect(headersFile).toContain("script-src 'self' 'wasm-unsafe-eval'");
    expect(headersFile).toContain("img-src 'self' blob:");
    expect(headersFile).toContain("worker-src 'self'");
    expect(headersFile).toContain("frame-ancestors 'none'");
    expect(headersFile).not.toMatch(/(^|[\s;])'unsafe-eval'/);
    expect(headersFile).not.toContain('unsafe-inline');
    // Phase 2 photos: only Cloudinary delivery (img-src) and upload API (connect-src) are added.
    const httpsOrigins = headersFile.match(/https:\/\/[^\s;]+/g) ?? [];
    expect([...new Set(httpsOrigins)].sort()).toEqual(['https://api.cloudinary.com', 'https://res.cloudinary.com']);
    expect(headersFile).toContain("img-src 'self' blob: https://res.cloudinary.com;");
    expect(headersFile).toContain("connect-src 'self' https://api.cloudinary.com;");
    expect(headersFile).toContain("script-src 'self' 'wasm-unsafe-eval';");
    expect(headersFile).toContain("object-src 'none'");
    expect(csp).toContain("img-src 'self' blob: https://res.cloudinary.com;");
    expect(csp).toContain("connect-src 'self' https://api.cloudinary.com;");
    expect(csp).toContain("script-src 'self' 'wasm-unsafe-eval';");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(headersFile).toContain("connect-src 'self'");
    expect(headersFile).not.toContain('wss://');
    expect(SECURITY_HEADERS['Content-Security-Policy']).toContain("connect-src 'self'");
    expect(headersFile).toContain('X-Content-Type-Options: nosniff');
    expect(headersFile).toContain('Referrer-Policy: no-referrer');
    expect(headersFile).toContain('X-Frame-Options: DENY');
    expect(headersFile).toContain('Permissions-Policy:');
    expect(csp).toContain("'wasm-unsafe-eval'");
    expect(csp).not.toMatch(/(^|[\s;])'unsafe-eval'/);
    expect(csp).not.toContain('unsafe-inline');
  });

  it('keeps index.html free of inline scripts', () => {
    const html = readFileSync(join(process.cwd(), 'index.html'), 'utf8');
    expect(html).not.toMatch(/<script(?![^>]*src=)/i);
    expect(html).not.toContain(`java${'script:'}`);
  });
});
