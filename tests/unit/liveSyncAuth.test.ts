import { describe, expect, it } from '@rstest/core';
import { liveSyncSignaturePayload as pagesPayload, signLiveSyncPublish } from '../../functions/lib/liveSyncAuth.ts';
import { liveSyncSignaturePayload as workerPayload, signInternalPublish } from '../../workers/live-sync/src/auth.ts';

const SECRET = 'live-sync-internal-secret-32bytes!!';

describe('live-sync publish signatures', () => {
  it('signs method, pathname, and body the same way on Pages and the Worker', async () => {
    const body = JSON.stringify({ status: 'draft', version: 4, snapshot: null });
    expect(pagesPayload('POST', '/internal/t/tourney-a/publish', body)).toBe(workerPayload('post', '/internal/t/tourney-a/publish', body));
    const pages = await signLiveSyncPublish(SECRET, 'POST', '/internal/t/tourney-a/publish', body);
    const worker = await signInternalPublish(SECRET, 'POST', '/internal/t/tourney-a/publish', body);
    expect(pages).toBe(worker);
    expect(pages).toMatch(/^[0-9a-f]{64}$/);
  });
});
