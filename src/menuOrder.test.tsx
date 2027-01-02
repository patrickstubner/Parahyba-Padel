import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, rs } from '@rstest/core';
import { COPY } from './i18n.ts';
import { AppMenu, type MenuAccount } from './ui/AppMenu.tsx';

afterEach(() => cleanup());

type State = {
  name: string;
  account?: MenuAccount | null;
  isSuperAdmin?: boolean;
  spectator?: boolean;
};

const states: State[] = [
  { name: 'signed out' },
  { name: 'administrator', isSuperAdmin: true, account: { name: 'Admin', role: 'administrator' } },
  { name: 'administrator without account summary', isSuperAdmin: true },
  { name: 'organizer', account: { name: 'Organizer', role: 'organizer' } },
  { name: 'co-organizer', account: { name: 'Co-organizer', role: 'coOrganizer' } },
];

function renderMenu(state: State, withCurrent: boolean, installHidden: boolean) {
  const onOpenPage = rs.fn();
  const view = render(
    <AppMenu
      copy={COPY.de}
      view="setup"
      current={
        withCurrent
          ? {
              kind: 'running',
              tournament: {
                id: 't1',
                title: 'Club tournament',
                date: '2027-01-02',
                status: 'running',
                format: 'Americano',
              },
            }
          : null
      }
      currentOpensSetup={false}
      spectator={state.spectator}
      isSuperAdmin={state.isSuperAdmin}
      account={state.account ?? null}
      installHidden={installHidden}
      onView={() => undefined}
      onOpenCurrent={() => undefined}
      onOpenTv={() => undefined}
      onOpenPage={onOpenPage}
    />,
  );
  const order = [...view.container.querySelectorAll('nav button')].map((button) => {
    const attributes = [...button.attributes].map((attribute) => attribute.name);
    return attributes.filter((name) => name.startsWith('data-menu-')).join('+');
  });
  return { order, onOpenPage, container: view.container };
}

describe('main menu order', () => {
  for (const state of states) {
    for (const withCurrent of [false, true]) {
      for (const installHidden of [false, true]) {
        it(`places system status directly before sign-in or sign-out: ${state.name}, current=${withCurrent}, installed=${installHidden}`, () => {
          const { order, onOpenPage, container } = renderMenu(state, withCurrent, installHidden);
          expect(order).toEqual([
            ...(withCurrent ? ['data-menu-current', 'data-menu-tv'] : []),
            'data-menu-setup',
            'data-menu-overview',
            'data-menu-invite',
            'data-menu-photos',
            'data-menu-sponsors',
            ...(state.isSuperAdmin ? ['data-menu-users'] : []),
            'data-menu-sys',
            state.account ? 'data-menu-admin+data-menu-signout' : 'data-menu-admin',
            ...(installHidden ? [] : ['data-menu-install']),
            'data-menu-version-link',
          ]);
          const accountEntry = container.querySelector('[data-menu-admin="1"]');
          expect(accountEntry?.textContent).toContain(state.account ? COPY.de.adminLogout : COPY.de.adminNav);
          const systemEntry = container.querySelector('[data-menu-sys="1"]') as HTMLElement;
          expect(systemEntry.nextElementSibling).toBe(accountEntry);
          fireEvent.click(systemEntry);
          expect(onOpenPage).toHaveBeenCalledWith('system');
        });
      }
    }
  }

  for (const withCurrent of [false, true]) {
    it(`keeps the spectator menu unchanged, current=${withCurrent}`, () => {
      const { order } = renderMenu({ name: 'spectator', spectator: true }, withCurrent, false);
      expect(order).toEqual([
        ...(withCurrent ? ['data-menu-current', 'data-menu-tv'] : []),
        'data-menu-access+data-menu-signin',
        'data-menu-install',
        'data-menu-version-link',
      ]);
      expect(screen.queryByText(COPY.de.systemStatusDetail)).not.toBeInTheDocument();
    });
  }
});
