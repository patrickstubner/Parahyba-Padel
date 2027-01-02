import { APP_VERSION, type CopyBundle } from '../i18n.ts';
import type { MenuCurrentResult } from '../state/menuCurrent.ts';
import type { AppView } from '../state/storage.ts';
import { TvIcon } from './TvIcon.tsx';

/** Dedicated pages opened from the menu (each replaces the main view instead of overlaying it). */
export type AppPage = 'system' | 'versions' | 'users' | 'photos' | 'sponsors' | 'invite' | 'admin' | 'install';

export type MenuAccountRole = 'administrator' | 'organizer' | 'coOrganizer';

export interface MenuAccount {
  /** Display name or email of the signed-in user, if known. */
  name: string | null;
  role: MenuAccountRole;
}

/** The single menu entry that may be marked active at any time. */
export type MenuTarget =
  | 'current'
  | 'tv'
  | 'setup'
  | 'overview'
  | 'invite'
  | 'system'
  | 'photos'
  | 'sponsors'
  | 'users'
  | 'admin'
  | 'versions'
  | 'install';

interface AppMenuProps {
  copy: CopyBundle;
  view: AppView;
  current: MenuCurrentResult | null;
  currentOpensSetup: boolean;
  spectator?: boolean;
  appPage?: AppPage | null;
  /** True when the dedicated sign-in page is shown (menu item or /admin route). */
  adminPageOpen?: boolean;
  isSuperAdmin?: boolean;
  /** Signed-in account summary, or null when nobody is signed in. */
  account?: MenuAccount | null;
  onSignOut?: () => void;
  onView: (view: AppView) => void;
  onOpenCurrent: () => void;
  onOpenTv: () => void;
  onOpenPage: (page: AppPage) => void;
  /** True when the app already runs as an installed app; hides the install entry. */
  installHidden?: boolean;
  onInstall?: () => void;
  onInvite?: () => void;
  /** Opens the email + password sign-in page from a spectator view. */
  onSpectatorSignIn?: () => void;
  onAdmin?: () => void;
  onUsers?: () => void;
}

function formatMenuDate(iso: string): string {
  const parts = iso.slice(0, 10).split('-');
  return parts.length === 3 ? `${parts[2]}.${parts[1]}.${parts[0]}` : iso;
}

/**
 * Resolves exactly one active menu target: an open menu page wins over the
 * underlying main view, so never two entries are active at the same time.
 */
export function activeMenuTarget(
  view: AppView,
  appPage: AppPage | null,
  adminPageOpen: boolean,
  spectator = false,
): MenuTarget | null {
  if (appPage) {
    return appPage;
  }
  if (adminPageOpen) {
    return 'admin';
  }
  // Spectators only ever see the shared tournament (or its TV mode), whatever view is stored locally.
  if (spectator) {
    return view === 'tv' ? 'tv' : 'current';
  }
  if (view === 'tv') {
    return 'tv';
  }
  if (view === 'setup') {
    return 'setup';
  }
  if (view === 'overview') {
    return 'overview';
  }
  if (view === 'live') {
    return 'current';
  }
  return null;
}

export function AppMenu({
  copy,
  view,
  current,
  currentOpensSetup,
  spectator = false,
  appPage = null,
  adminPageOpen = false,
  isSuperAdmin = false,
  account = null,
  onSignOut,
  onView,
  onOpenCurrent,
  onOpenTv,
  onOpenPage,
  installHidden = false,
  onInstall,
  onInvite,
  onSpectatorSignIn,
  onAdmin,
  onUsers,
}: AppMenuProps) {
  const roleLabel =
    account?.role === 'administrator'
      ? copy.roleAdministrator
      : account?.role === 'coOrganizer'
        ? copy.roleCoOrganizer
        : copy.roleOrganizer;
  const badge =
    current?.kind === 'running' ? copy.currentRunning : current?.kind === 'open' ? copy.currentOpen : copy.currentRecent;
  const active = activeMenuTarget(view, appPage, adminPageOpen, spectator);
  const itemClass = (target: MenuTarget, extra = '') =>
    `pp-menu-item${extra}${active === target ? ' is-active' : ''}`;
  const currentActive = active === 'current' ? 'page' : undefined;

  return (
    <nav className="pp-menu" aria-label={copy.menuLabel}>
      <div className="pp-menu-kicker">
        {spectator ? copy.menuLabel : `${copy.menuLabel} · ${isSuperAdmin ? copy.menuSignedIn : copy.menuOrganizer}`}
      </div>
      {current ? (
        <button
          type="button"
          className={active === 'current' ? 'pp-current-card is-active' : 'pp-current-card'}
          data-menu-current="1"
          aria-current={currentActive}
          onClick={onOpenCurrent}
        >
          <span className={current.kind === 'recent' ? 'pp-badge is-recent' : 'pp-badge'}>{badge}</span>
          <strong>{current.tournament.title}</strong>
          <span className="pp-muted">
            {formatMenuDate(current.tournament.date)} · {current.tournament.format} · {copy.openTournament} ›
          </span>
        </button>
      ) : null}
      {current ? (
        <button
          type="button"
          className={itemClass('tv')}
          data-menu-tv="1"
          aria-current={active === 'tv' ? 'page' : undefined}
          onClick={onOpenTv}
        >
          <strong>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
              <TvIcon size={17} />
              {copy.tvMode}
            </span>
          </strong>
          <span>{copy.tvModeDetail}</span>
        </button>
      ) : null}
      {spectator ? (
        <button
          type="button"
          className={itemClass('admin')}
          data-menu-access="1"
          data-menu-signin="1"
          aria-current={active === 'admin' ? 'page' : undefined}
          onClick={onSpectatorSignIn}
        >
          <strong>{copy.adminNav}</strong>
          <span>{copy.adminNavDetail}</span>
        </button>
      ) : null}
      {spectator ? null : (
        <>
          <button
            type="button"
            className={itemClass('setup')}
            data-menu-setup="1"
            aria-current={active === 'setup' ? 'page' : undefined}
            onClick={() => onView('setup')}
          >
            <strong>{copy.newTournament}</strong>
            <span>{copy.newTournamentDetail}</span>
          </button>
          <button
            type="button"
            className={itemClass('overview')}
            data-menu-overview="1"
            aria-current={active === 'overview' ? 'page' : undefined}
            onClick={() => onView('overview')}
          >
            <strong>{copy.tournamentsNav}</strong>
            <span>{isSuperAdmin ? copy.tournamentsNavAdminDetail : copy.tournamentsNavDetail}</span>
          </button>
          <button
            type="button"
            className={itemClass('invite', ' is-lime')}
            data-menu-invite="1"
            aria-current={active === 'invite' ? 'page' : undefined}
            onClick={onInvite}
          >
            <strong>{'🔗 ' + copy.inviteOrganizer}</strong>
            <span>{copy.inviteOrganizerDetail}</span>
          </button>
          <button
            type="button"
            className={itemClass('photos')}
            data-menu-photos="1"
            aria-current={active === 'photos' ? 'page' : undefined}
            onClick={() => onOpenPage('photos')}
          >
            <strong>{'🖼️ ' + copy.photoManageNav}</strong>
            <span>{copy.photoManageNavDetail}</span>
          </button>
          <button
            type="button"
            className={itemClass('sponsors')}
            data-menu-sponsors="1"
            aria-current={active === 'sponsors' ? 'page' : undefined}
            onClick={() => onOpenPage('sponsors')}
          >
            <strong>{'🤝 ' + copy.sponsorsManageNav}</strong>
            <span>{copy.sponsorsManageNavDetail}</span>
          </button>
        </>
      )}
      {!spectator && isSuperAdmin ? (
        <button
          type="button"
          className={itemClass('users')}
          data-menu-users="1"
          aria-current={active === 'users' ? 'page' : undefined}
          onClick={onUsers}
        >
          <strong>{'👥 ' + copy.usersNav}</strong>
          <span>{copy.usersNavDetail}</span>
        </button>
      ) : null}
      {spectator ? null : (
        <button
          type="button"
          className={itemClass('system')}
          data-menu-sys="1"
          aria-current={active === 'system' ? 'page' : undefined}
          onClick={() => onOpenPage('system')}
        >
          <strong>{'📊 ' + copy.systemStatus}</strong>
          <span>{copy.systemStatusDetail}</span>
        </button>
      )}
      {spectator ? null : account ? (
        <button type="button" className="pp-menu-item pp-menu-signout" data-menu-admin="1" data-menu-signout="1" onClick={onSignOut}>
          <strong>{copy.adminLogout}</strong>
          <span className="pp-menu-signout-account" data-menu-account="1">
            <span className="pp-menu-account-label">{copy.menuAccountSignedIn}</span>
            {account.name ? <span className="pp-menu-account-name">{account.name}</span> : null}
            <span className="pp-menu-account-role" data-menu-account-role="1">
              {roleLabel}
            </span>
          </span>
        </button>
      ) : (
        <button
          type="button"
          className={itemClass('admin')}
          data-menu-admin="1"
          aria-current={active === 'admin' ? 'page' : undefined}
          onClick={onAdmin}
        >
          <strong>{copy.adminNav}</strong>
          <span>{copy.adminNavDetail}</span>
        </button>
      )}
      {installHidden ? null : (
        <button
          type="button"
          className={itemClass('install')}
          data-menu-install="1"
          aria-current={active === 'install' ? 'page' : undefined}
          onClick={onInstall}
        >
          <strong>{'📲 ' + copy.installApp}</strong>
          <span>{copy.installAppDetail}</span>
        </button>
      )}
      <div className="pp-menu-version" data-menu-version="1">
        <button
          type="button"
          className={active === 'versions' ? 'pp-menu-version-link is-active' : 'pp-menu-version-link'}
          data-menu-version-link="1"
          aria-current={active === 'versions' ? 'page' : undefined}
          aria-label={`${copy.versionLabel} ${APP_VERSION}${copy.versionsOpenAriaSuffix}`}
          title={copy.versionsOpen}
          onClick={() => onOpenPage('versions')}
        >
          {`${copy.versionLabel} ${APP_VERSION} ›`}
        </button>
      </div>
      {currentOpensSetup ? null : null}
    </nav>
  );
}
