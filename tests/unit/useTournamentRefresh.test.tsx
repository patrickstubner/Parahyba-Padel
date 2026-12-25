import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, rs } from '@rstest/core';
import { useState } from 'react';
import { useTournamentRefresh } from '../../src/state/useTournamentRefresh.ts';
import { emptyDraft } from '../../src/state/templates.ts';
import type { AppSession } from '../../src/state/storage.ts';

function payload(slug: string, version: number, title: string) {
  return {
    slug,
    title,
    eventDate: '2026-12-25',
    format: 'americano',
    status: 'live',
    version,
    scoreUnit: 'games',
    scoreMode: 'total',
    targetValue: 6,
    startTime: null,
    endTime: null,
    groups: [],
    courts: [{ number: 1, name: 'Quadra 1', livestreamUrl: null }],
    players: [
      { id: 'p1', name: 'Ana', groupId: null, active: true, joinedFromRound: 1 },
      { id: 'p2', name: 'Bob', groupId: null, active: true, joinedFromRound: 1 },
      { id: 'p3', name: 'Mia', groupId: null, active: true, joinedFromRound: 1 },
      { id: 'p4', name: 'Leo', groupId: null, active: true, joinedFromRound: 1 },
    ],
    matches: [],
    groupRounds: { '': 1 },
  };
}

function fallbackSession(): AppSession {
  return {
    version: 1,
    locale: 'pt-BR',
    view: 'setup',
    draft: emptyDraft('2026-12-25'),
    tournament: null,
    pendingScores: {},
  };
}

class ControllableSocket {
  static instances: ControllableSocket[] = [];
  onopen: ((event: Event) => void) | null = null;
  onclose: ((event: Event) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  onmessage: ((event: MessageEvent) => void) | null = null;
  constructor() {
    ControllableSocket.instances.push(this);
  }
  send() {
    return undefined;
  }
  close() {
    this.onclose?.(new Event('close'));
  }
  open() {
    this.onopen?.(new Event('open'));
  }
  drop() {
    this.onclose?.(new Event('close'));
  }
  push(data: unknown) {
    this.onmessage?.(new MessageEvent('message', { data: JSON.stringify(data) }));
  }
}

function Probe({ slug }: { slug: string }) {
  const [title, setTitle] = useState('');
  const [version, setVersion] = useState(0);
  const refresh = useTournamentRefresh({
    enabled: true,
    slug,
    localTournament: null,
    fallbackSession: fallbackSession(),
    publicReadOnly: true,
    onRemoteTournament: (tournament) => {
      setTitle(tournament.title);
      setVersion(tournament.version);
    },
    onLocalSession: () => undefined,
  });
  return (
    <div>
      <span data-status={refresh.liveSyncStatus}>{refresh.liveSyncStatus}</span>
      <span data-title={title}>{title}</span>
      <span data-version={String(version)}>{version}</span>
    </div>
  );
}

describe('useTournamentRefresh live-sync guards', () => {
  beforeEach(() => {
    ControllableSocket.instances = [];
    rs.stubGlobal('WebSocket', ControllableSocket);
  });

  afterEach(() => {
    rs.unstubAllGlobals();
    rs.useRealTimers();
  });

  it('polls when a version-only update advances past the last applied version', async () => {
    const fetchMock = rs.fn(async () => {
      if (fetchMock.mock.calls.length <= 1) {
        return new Response(JSON.stringify({ error: 'not_found' }), { status: 404 });
      }
      return new Response(JSON.stringify(payload('club-open', 3, 'Polled Title')), { status: 200, headers: { ETag: '"3"', 'Content-Type': 'application/json' } });
    });
    rs.stubGlobal('fetch', fetchMock);
    render(<Probe slug="club-open" />);
    await act(async () => {
      await Promise.resolve();
      ControllableSocket.instances[0]?.open();
      ControllableSocket.instances[0]?.push({
        type: 'update',
        slug: 'club-open',
        version: 2,
        updatedAt: '2026-12-25T12:00:00Z',
        snapshot: payload('club-open', 2, 'Socket Title'),
      });
    });
    expect(screen.getByText('Socket Title')).toBeInTheDocument();
    const callsBefore = fetchMock.mock.calls.length;
    await act(async () => {
      ControllableSocket.instances[0]?.push({
        type: 'update',
        slug: 'club-open',
        version: 3,
        updatedAt: '2026-12-25T12:01:00Z',
        snapshot: null,
      });
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(fetchMock.mock.calls.length).toBeGreaterThan(callsBefore);
    expect(await screen.findByText('Polled Title')).toBeInTheDocument();
  });

  it('ignores stale lower-version snapshots and resets the version guard when the slug changes', async () => {
    rs.stubGlobal(
      'fetch',
      rs.fn(async () => new Response(JSON.stringify({ error: 'not_found' }), { status: 404 })),
    );
    const view = render(<Probe slug="club-open" />);
    await act(async () => {
      ControllableSocket.instances[0]?.open();
      ControllableSocket.instances[0]?.push({
        type: 'update',
        slug: 'club-open',
        version: 5,
        updatedAt: '2026-12-25T12:00:00Z',
        snapshot: payload('club-open', 5, 'Fresh Title'),
      });
    });
    expect(screen.getByText('Fresh Title')).toBeInTheDocument();
    await act(async () => {
      ControllableSocket.instances[0]?.push({
        type: 'update',
        slug: 'club-open',
        version: 3,
        updatedAt: '2026-12-25T11:00:00Z',
        snapshot: payload('club-open', 3, 'Stale Title'),
      });
    });
    expect(screen.getByText('Fresh Title')).toBeInTheDocument();
    expect(screen.queryByText('Stale Title')).not.toBeInTheDocument();

    view.rerender(<Probe slug="other-open" />);
    await act(async () => {
      ControllableSocket.instances.at(-1)?.open();
      ControllableSocket.instances.at(-1)?.push({
        type: 'update',
        slug: 'other-open',
        version: 1,
        updatedAt: '2026-12-25T12:02:00Z',
        snapshot: payload('other-open', 1, 'Other Title'),
      });
    });
    expect(await screen.findByText('Other Title')).toBeInTheDocument();
  });

  it('retries a snapshot-null update that arrived while an earlier poll was in flight', async () => {
    let releaseFirst: ((value: Response) => void) | undefined;
    const fetchMock = rs.fn(() => {
      if (fetchMock.mock.calls.length === 1) {
        return new Promise<Response>((resolve) => {
          releaseFirst = resolve;
        });
      }
      return Promise.resolve(
        new Response(JSON.stringify(payload('club-open', 4, 'Follow-up Title')), {
          status: 200,
          headers: { ETag: '"4"', 'Content-Type': 'application/json' },
        }),
      );
    });
    rs.stubGlobal('fetch', fetchMock);
    render(<Probe slug="club-open" />);
    await act(async () => {
      await Promise.resolve();
    });
    expect(fetchMock.mock.calls.length).toBe(1);
    await act(async () => {
      ControllableSocket.instances[0]?.open();
      ControllableSocket.instances[0]?.push({
        type: 'update',
        slug: 'club-open',
        version: 4,
        updatedAt: '2026-12-25T12:03:00Z',
        snapshot: null,
      });
    });
    expect(fetchMock.mock.calls.length).toBe(1);
    await act(async () => {
      releaseFirst?.(
        new Response(JSON.stringify(payload('club-open', 2, 'Initial Title')), {
          status: 200,
          headers: { ETag: '"2"', 'Content-Type': 'application/json' },
        }),
      );
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(fetchMock.mock.calls.length).toBe(2);
    expect(await screen.findByText('Follow-up Title')).toBeInTheDocument();
    expect(screen.queryByText('Initial Title')).not.toBeInTheDocument();
  });

  it('keeps the reconnecting status while backoff polling is active', async () => {
    rs.useFakeTimers();
    rs.stubGlobal(
      'fetch',
      rs.fn(async () => new Response(JSON.stringify({ error: 'not_found' }), { status: 404 })),
    );
    render(<Probe slug="club-open" />);
    await act(async () => {
      ControllableSocket.instances[0]?.open();
    });
    expect(screen.getByText('live')).toBeInTheDocument();
    await act(async () => {
      ControllableSocket.instances[0]?.drop();
    });
    expect(screen.getByText('reconnecting')).toBeInTheDocument();
    expect(screen.queryByText('polling')).not.toBeInTheDocument();
  });
});
