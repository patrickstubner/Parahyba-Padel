import { APP_VERSION, type CopyBundle } from '../i18n.ts';
import type { MenuCurrentResult } from '../state/menuCurrent.ts';
import type { AppView } from '../state/storage.ts';
import { TvIcon } from './TvIcon.tsx';

export type AppPage = 'system' | 'versions' | 'users' | 'photos';

export type MenuAccountRole = 'administrator' | 'organizer' | 'coOrganizer';

export interface MenuAccount {
  /** Display name or email of the signed-in user, if known. */
  name: string | null;
  role: MenuAccountRole;
}

interface AppMenuProps {
  copy: CopyBundle;
  view: AppView;
  current: MenuCurrentResult | null;
  currentOpensSetup: boolean;
  spectator?: boolean;
  appPage?: AppPage | null;
  isSuperAdmin?: boolean;
  /** Signed-in account summary, or null when nobody is signed in. */
  account?: MenuAccount | null;
  onSignOut?: () => void;
  onView: (view: AppView) => void;
  onOpenCurrent: () => void;
  onOpenTv: () => void;
  onOpenPage: (page: AppPage) => void;
  onSoon: (message: string) => void;
  onInvite?: () => void;
  onOrganizerAccess?: () => void;
  onAdmin?: () => void;
  onUsers?: () => void;
}

function formatMenuDate(iso: string): string {
  const parts = iso.slice(0, 10).split('-');
  return parts.length === 3 ? `${parts[2]}.${parts[1]}.${parts[0]}` : iso;
}

export function AppMenu({
  copy,
  view,
  current,
  currentOpensSetup,
  spectator = false,
  appPage = null,
  isSuperAdmin = false,
  account = null,
  onSignOut,
  onView,
  onOpenCurrent,
  onOpenTv,
  onOpenPage,
  onSoon,
  onInvite,
  onOrganizerAccess,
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

  return (
    <nav className="pp-menu" aria-label={copy.menuLabel}>
      <div className="pp-menu-kicker">
        {spectator ? copy.menuLabel : `${copy.menuLabel} · ${isSuperAdmin ? copy.menuSignedIn : copy.menuOrganizer}`}
      </div>
      {account && !spectator ? (
        <div className="pp-menu-account" data-menu-account="1">
          <span aria-hidden="true">👤</span>
          <span className="pp-menu-account-text">
            <span className="pp-menu-account-label">{copy.menuAccountSignedIn}</span>
            {account.name ? <strong className="pp-menu-account-name">{account.name}</strong> : null}
          </span>
          <span className="pp-menu-account-role" data-menu-account-role="1">
            {roleLabel}
          </span>
        </div>
      ) : null}
      {current ? (
        <button type="button" className="pp-current-card" data-menu-current="1" onClick={onOpenCurrent}>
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
          className={view === 'tv' ? 'pp-menu-item is-active' : 'pp-menu-item'}
          data-menu-tv="1"
          aria-current={view === 'tv' ? 'page' : undefined}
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
        <button type="button" className="pp-menu-item" data-menu-access="1" onClick={onOrganizerAccess}>
          <strong>{'🔗 ' + copy.organizerAccess}</strong>
          <span>{copy.organizerAccessDetail}</span>
        </button>
      ) : null}
      {spectator ? null : (
        <>
          <button
            type="button"
            className={view === 'setup' ? 'pp-menu-item is-active' : 'pp-menu-item'}
            onClick={() => onView('setup')}
          >
            <strong>{copy.newTournament}</strong>
            <span>{copy.newTournamentDetail}</span>
          </button>
          <button
            type="button"
            className={view === 'overview' ? 'pp-menu-item is-active' : 'pp-menu-item'}
            onClick={() => onView('overview')}
          >
            <strong>{copy.tournamentsNav}</strong>
            <span>{isSuperAdmin ? copy.tournamentsNavAdminDetail : copy.tournamentsNavDetail}</span>
          </button>
          <button type="button" className="pp-menu-item is-lime" data-menu-invite="1" onClick={onInvite}>
            <strong>{'🔗 ' + copy.inviteOrganizer}</strong>
            <span>{copy.inviteOrganizerDetail}</span>
          </button>
          <button
            type="button"
            className={appPage === 'system' ? 'pp-menu-item is-active' : 'pp-menu-item'}
            data-menu-sys="1"
            onClick={() => onOpenPage('system')}
          >
            <strong>{'📊 ' + copy.systemStatus}</strong>
            <span>{copy.systemStatusDetail}</span>
          </button>
          <button
            type="button"
            className={appPage === 'photos' ? 'pp-menu-item is-active' : 'pp-menu-item'}
            data-menu-photos="1"
            onClick={() => onOpenPage('photos')}
          >
            <strong>{'🖼️ ' + copy.photoManageNav}</strong>
            <span>{copy.photoManageNavDetail}</span>
          </button>
        </>
      )}
      {!spectator && isSuperAdmin ? (
        <button
          type="button"
          className={appPage === 'users' ? 'pp-menu-item is-active' : 'pp-menu-item'}
          data-menu-users="1"
          aria-current={appPage === 'users' ? 'page' : undefined}
          onClick={onUsers}
        >
          <strong>{'👥 ' + copy.usersNav}</strong>
          <span>{copy.usersNavDetail}</span>
        </button>
      ) : null}
      {spectator ? null : account ? (
        <button type="button" className="pp-menu-item" data-menu-admin="1" data-menu-signout="1" onClick={onSignOut}>
          <strong>{copy.adminLogout}</strong>
          <span>{copy.menuSignOutDetail}</span>
        </button>
      ) : (
        <button type="button" className="pp-menu-item" data-menu-admin="1" onClick={onAdmin}>
          <strong>{copy.adminNav}</strong>
          <span>{copy.adminNavDetail}</span>
        </button>
      )}
      <button type="button" className="pp-menu-item" onClick={() => onSoon(copy.comingSoon)}>
        <strong>{'📲 ' + copy.installApp}</strong>
        <span>{copy.installAppDetail}</span>
      </button>
      <div className="pp-menu-version" data-menu-version="1">
        <button
          type="button"
          className="pp-menu-version-link"
          data-menu-version-link="1"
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
