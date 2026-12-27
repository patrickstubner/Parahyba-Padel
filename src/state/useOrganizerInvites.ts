import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CopyBundle } from '../i18n.ts';
import {
  createInvite,
  ensureOrganizerSession,
  fetchSession,
  listOrganizers,
  logoutOrganizer,
  previewInvite,
  probeOrganizerApi,
  setOrganizerTournamentSlug,
  randomClientToken,
  redeemInvite,
  refreshQr,
  replaceInvite,
  revokeOrganizer,
  type InvitePreview,
  type InviteSecrets,
  type OrganizerRecord,
  type OrganizerRole,
} from '../lib/organizerApi.ts';
import { clearInviteHash, takeInviteTokenFromLocation } from '../lib/inviteToken.ts';

interface UseOrganizerInvitesArgs {
  copy: CopyBundle;
  slug: string | null;
  title: string;
  inviteRoute: boolean;
  enabled: boolean;
  onToast: (message: string) => void;
}

function localOwner(): OrganizerRecord {
  return { id: 'owner-local', name: 'Organizador', note: '', role: 'owner', status: 'active' };
}

export function useOrganizerInvites({ copy, slug, title, inviteRoute, enabled, onToast }: UseOrganizerInvitesArgs) {
  const [apiReady, setApiReady] = useState(false);
  const [apiChecked, setApiChecked] = useState(false);
  const [organizers, setOrganizers] = useState<OrganizerRecord[]>([localOwner()]);
  const [secrets, setSecrets] = useState<Record<string, InviteSecrets>>({});
  const [inviteName, setInviteName] = useState('');
  const [inviteNote, setInviteNote] = useState('');
  const [inviteCardId, setInviteCardId] = useState('');
  const [inviteSheetOpen, setInviteSheetOpen] = useState(false);
  const [accessInfoOpen, setAccessInfoOpen] = useState(false);
  const [loggedInAs, setLoggedInAs] = useState('');
  const [sessionRole, setSessionRole] = useState<OrganizerRole | null>(null);
  const [inviteToken, setInviteToken] = useState<string | null>(() => (inviteRoute ? takeInviteTokenFromLocation() : null));
  const [activation, setActivation] = useState<'idle' | 'confirm' | 'dead' | 'done' | 'unavailable'>(() =>
    inviteRoute ? 'confirm' : 'idle',
  );
  const [deadReason, setDeadReason] = useState<'used' | 'expired' | 'revoked' | 'invalid'>('invalid');
  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const inviteTokenRef = useRef(inviteToken);
  const redeemedRef = useRef(false);

  const apiUnavailable = apiChecked && !apiReady;
  const canManage = !apiReady || sessionRole === 'owner';

  const refreshList = useCallback(async () => {
    const rows = await listOrganizers();
    if (rows) {
      setOrganizers(rows);
    }
  }, []);

  useEffect(() => {
    inviteTokenRef.current = inviteToken;
  }, [inviteToken]);

  setOrganizerTournamentSlug(inviteRoute ? null : slug);

  useEffect(() => {
    if (!enabled && !inviteRoute) {
      return;
    }
    let cancelled = false;
    void (async () => {
      const ready = await probeOrganizerApi();
      if (cancelled) {
        return;
      }
      setApiReady(ready);
      setApiChecked(true);
      if (!ready || !slug) {
        if (!ready) {
          setSessionRole('owner');
        }
        return;
      }
      const session = await fetchSession();
      if (session) {
        setSessionRole(session.organizer.role);
        setLoggedInAs(session.organizer.role === 'co_organizer' ? session.organizer.name : '');
        await refreshList();
        return;
      }
      if (!inviteRoute) {
        const ensured = await ensureOrganizerSession({ slug, title, ownerName: 'Organizador' });
        if (ensured) {
          setSessionRole('owner');
          await refreshList();
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [enabled, inviteRoute, refreshList, slug, title]);

  useEffect(() => {
    if (!inviteRoute) {
      return;
    }
    const onHashChange = () => {
      const token = takeInviteTokenFromLocation();
      if (window.location.hash) {
        clearInviteHash();
      }
      if (redeemedRef.current) {
        return;
      }
      if (token) {
        inviteTokenRef.current = token;
        setInviteToken(token);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [inviteRoute]);

  useEffect(() => {
    if (!inviteRoute || redeemedRef.current) {
      return;
    }
    const token = inviteTokenRef.current ?? inviteToken;
    let cancelled = false;
    void (async () => {
      if (!token) {
        setDeadReason('invalid');
        setActivation('dead');
        return;
      }
      const ready = await probeOrganizerApi();
      if (cancelled || redeemedRef.current) {
        return;
      }
      setApiReady(ready);
      setApiChecked(true);
      if (!ready) {
        setActivation('unavailable');
        return;
      }
      const result = await previewInvite(token);
      if (cancelled || redeemedRef.current) {
        return;
      }
      if ('reason' in result) {
        setDeadReason(result.reason === 'revoked' ? 'revoked' : result.reason === 'expired' ? 'expired' : result.reason === 'used' ? 'used' : 'invalid');
        setActivation(result.reason === 'unavailable' ? 'unavailable' : 'dead');
        return;
      }
      setPreview(result);
      setActivation('confirm');
    })();
    return () => {
      cancelled = true;
    };
  }, [inviteRoute, inviteToken]);

  const coCount = useMemo(() => organizers.filter((row) => row.role === 'co_organizer').length, [organizers]);

  async function handleCreate() {
    if (!canManage) {
      return;
    }
    const name = inviteName.trim().replace(/\s+/g, ' ');
    if (name.length < 2) {
      onToast(copy.inviteNeedName);
      return;
    }
    if (organizers.some((row) => row.role === 'co_organizer' && row.status !== 'revoked' && row.name.toLowerCase() === name.toLowerCase())) {
      onToast(copy.inviteDuplicate);
      return;
    }
    if (apiReady) {
      const created = await createInvite(name, inviteNote.trim());
      if ('error' in created) {
        onToast(created.error === 'already_invited' ? copy.inviteDuplicate : copy.errorGeneric);
        return;
      }
      setOrganizers((current) => [...current.filter((row) => row.id !== created.organizer.id), created.organizer]);
      setSecrets((current) => ({ ...current, [created.organizer.id]: created.secrets }));
      setInviteCardId(created.organizer.id);
    } else {
      const id = `local-${Date.now().toString(36)}`;
      const organizer: OrganizerRecord = { id, name, note: inviteNote.trim(), role: 'co_organizer', status: 'open' };
      const now = Date.now();
      setOrganizers((current) => [...current, organizer]);
      setSecrets((current) => ({
        ...current,
        [id]: {
          organizerId: id,
          linkToken: randomClientToken(),
          qrToken: randomClientToken(),
          linkExpiresAt: new Date(now + 24 * 60 * 60 * 1000).toISOString(),
          qrExpiresAt: new Date(now + 15 * 60 * 1000).toISOString(),
        },
      }));
      setInviteCardId(id);
    }
    setInviteName('');
    setInviteNote('');
    onToast(name + copy.inviteCreated);
  }

  async function handleRevoke(id: string) {
    const target = organizers.find((row) => row.id === id);
    if (!target || !canManage || target.role === 'owner') {
      return;
    }
    if (apiReady) {
      const ok = await revokeOrganizer(id);
      if (!ok) {
        onToast(copy.errorGeneric);
        return;
      }
      await refreshList();
    } else {
      setOrganizers((current) => current.map((row) => (row.id === id ? { ...row, status: 'revoked' } : row)));
    }
    setSecrets((current) => {
      const next = { ...current };
      delete next[id];
      return next;
    });
    if (inviteCardId === id) {
      setInviteCardId('');
    }
    if (loggedInAs && loggedInAs === target.name) {
      setLoggedInAs('');
    }
    onToast(copy.inviteRevoked + target.name);
  }

  async function handleReplace(id: string) {
    const target = organizers.find((row) => row.id === id);
    if (!target || !canManage || target.role === 'owner') {
      return;
    }
    if (apiReady) {
      const replaced = await replaceInvite(id);
      if (!replaced) {
        onToast(copy.errorGeneric);
        return;
      }
      await refreshList();
      setSecrets((current) => ({ ...current, [id]: replaced.secrets }));
    } else {
      const now = Date.now();
      setOrganizers((current) => current.map((row) => (row.id === id ? { ...row, status: 'open' } : row)));
      setSecrets((current) => ({
        ...current,
        [id]: {
          organizerId: id,
          linkToken: randomClientToken(),
          qrToken: randomClientToken(),
          linkExpiresAt: new Date(now + 24 * 60 * 60 * 1000).toISOString(),
          qrExpiresAt: new Date(now + 15 * 60 * 1000).toISOString(),
        },
      }));
    }
    setInviteCardId(id);
    onToast(copy.inviteNewLink + ' ' + target.name + copy.inviteReplaced);
  }

  async function handleToggleCard(id: string) {
    if (inviteCardId === id) {
      setInviteCardId('');
      return;
    }
    const current = secrets[id];
    if (apiReady && current && current.qrExpiresAt && current.qrExpiresAt <= new Date().toISOString()) {
      const refreshed = await refreshQr(id);
      if (refreshed) {
        setSecrets((all) => ({ ...all, [id]: { ...current, qrToken: refreshed.qrToken, qrExpiresAt: refreshed.qrExpiresAt } }));
      }
    }
    setInviteCardId(id);
  }

  async function handleActivate() {
    const token = inviteTokenRef.current;
    if (!token) {
      return;
    }
    if (!apiReady) {
      setActivation('unavailable');
      return;
    }
    const result = await redeemInvite(token);
    if ('reason' in result) {
      if (result.reason === 'unavailable') {
        setActivation('unavailable');
        return;
      }
      setDeadReason(result.reason === 'revoked' ? 'revoked' : 'used');
      setActivation('dead');
      return;
    }
    redeemedRef.current = true;
    setPreview(result);
    setLoggedInAs(result.name);
    setActivation('done');
    onToast(copy.inviteActivated);
  }

  async function handleLogout() {
    await logoutOrganizer();
    setLoggedInAs('');
    setSessionRole(null);
    onToast(copy.loggedOut);
  }

  return {
    apiUnavailable,
    canManage,
    organizers,
    secrets,
    inviteName,
    inviteNote,
    inviteCardId,
    inviteSheetOpen,
    accessInfoOpen,
    loggedInAs,
    sessionRole,
    activation,
    deadReason,
    preview,
    coCount,
    setInviteName,
    setInviteNote,
    setInviteSheetOpen,
    setAccessInfoOpen,
    setActivation,
    handleCreate,
    handleRevoke,
    handleReplace,
    handleToggleCard,
    handleActivate,
    handleLogout,
  };
}
