import { render, screen } from '@testing-library/react';
import { describe, expect, it } from '@rstest/core';
import { COPY } from '../i18n.ts';
import { InvitePanel } from './InvitePanel.tsx';

describe('InvitePanel owner-row protections', () => {
  it('hides replace and revoke on the owner row and hides mutations for co-organizers', () => {
    const { rerender } = render(
      <InvitePanel
        copy={COPY['pt-BR']}
        title="Club Open"
        slug="club-open"
        organizers={[
          { id: 'owner-1', name: 'Ana Owner', note: '', role: 'owner', status: 'active' },
          { id: 'co-1', name: 'Bia Santos', note: '', role: 'co_organizer', status: 'open' },
        ]}
        secrets={{}}
        apiUnavailable={false}
        inviteName=""
        inviteNote=""
        inviteCardId=""
        canManage
        onName={() => undefined}
        onNote={() => undefined}
        onCreate={() => undefined}
        onToggleCard={() => undefined}
        onRevoke={() => undefined}
        onReplace={() => undefined}
        onCopy={() => undefined}
      />,
    );

    const ownerRow = document.querySelector('[data-invite-row="owner-1"]') as HTMLElement;
    expect(ownerRow.querySelector('[data-invite-revoke]')).toBeNull();
    expect(ownerRow.querySelector('[data-invite-new]')).toBeNull();
    expect(document.querySelector('[data-invite-row="co-1"] [data-invite-revoke="co-1"]')).not.toBeNull();

    rerender(
      <InvitePanel
        copy={COPY['pt-BR']}
        title="Club Open"
        slug="club-open"
        organizers={[
          { id: 'owner-1', name: 'Ana Owner', note: '', role: 'owner', status: 'active' },
          { id: 'co-1', name: 'Bia Santos', note: '', role: 'co_organizer', status: 'open' },
        ]}
        secrets={{}}
        apiUnavailable={false}
        inviteName=""
        inviteNote=""
        inviteCardId=""
        canManage={false}
        onName={() => undefined}
        onNote={() => undefined}
        onCreate={() => undefined}
        onToggleCard={() => undefined}
        onRevoke={() => undefined}
        onReplace={() => undefined}
        onCopy={() => undefined}
      />,
    );
    expect(screen.queryByRole('button', { name: COPY['pt-BR'].inviteCreate })).not.toBeInTheDocument();
    expect(document.querySelector('[data-invite-revoke]')).toBeNull();
    expect(document.querySelector('[data-invite-new]')).toBeNull();
  });
});
