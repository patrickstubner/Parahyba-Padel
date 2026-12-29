import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  createSponsorWithUpload,
  deleteSponsorApi,
  fetchClubSponsors,
  fetchTournamentSponsors,
  setTournamentSponsorVisibilityApi,
} from '../lib/sponsorApi.ts';
import { resolveActiveSponsors, sponsorHref, type ManagedSponsor, type PublicSponsor } from '../lib/sponsors.ts';

interface UseSponsorsArgs {
  publicReadOnly: boolean;
  tournamentSlug: string | null;
  publicSponsors: readonly PublicSponsor[] | undefined;
}

export function useSponsors({ publicReadOnly, tournamentSlug, publicSponsors }: UseSponsorsArgs) {
  const [remoteMode, setRemoteMode] = useState<'unknown' | 'remote' | 'preview'>('unknown');
  const [remoteClub, setRemoteClub] = useState<ManagedSponsor[]>([]);
  const [remoteTournament, setRemoteTournament] = useState<ManagedSponsor[]>([]);
  const [remoteVisibility, setRemoteVisibility] = useState<Record<string, boolean>>({});
  const [canManageRemoteTournament, setCanManageRemoteTournament] = useState(false);

  // In-session local preview state (used ONLY when backend migration 0011 is pending / unavailable in organizer mode).
  const [previewClub, setPreviewClub] = useState<ManagedSponsor[]>([]);
  const [previewTournamentByKey, setPreviewTournamentByKey] = useState<Record<string, ManagedSponsor[]>>({});
  const [previewVisibilityByKey, setPreviewVisibilityByKey] = useState<Record<string, Record<string, boolean>>>({});

  const scopeKey = tournamentSlug ?? '__draft__';
  const [refreshSeq, setRefreshSeq] = useState(0);

  const refresh = useCallback(() => {
    setRefreshSeq((n) => n + 1);
  }, []);

  useEffect(() => {
    if (publicReadOnly) return;
    let cancelled = false;
    async function run() {
      if (tournamentSlug && tournamentSlug !== 'torneio') {
        const res = await fetchTournamentSponsors(tournamentSlug);
        if (cancelled) return;
        if (res.ok) {
          setRemoteMode('remote');
          setRemoteClub(res.data.clubSponsors);
          setRemoteTournament(res.data.tournamentSponsors);
          const vis: Record<string, boolean> = {};
          for (const item of [...res.data.clubSponsors, ...res.data.tournamentSponsors]) {
            if (typeof item.visibleForTournament === 'boolean') {
              vis[item.id] = item.visibleForTournament;
            }
          }
          setRemoteVisibility(vis);
          setCanManageRemoteTournament(res.data.canManage && res.data.cloudinaryConfigured);
          return;
        }
        if (res.error === 'migration_pending' || res.error === 'unavailable') {
          setRemoteMode('preview');
          return;
        }
      }
      const clubRes = await fetchClubSponsors();
      if (cancelled) return;
      if (clubRes.ok) {
        setRemoteMode('remote');
        setRemoteClub(clubRes.data.sponsors);
        setRemoteTournament([]);
        setRemoteVisibility({});
        setCanManageRemoteTournament(false);
      } else if (clubRes.error === 'migration_pending' || clubRes.error === 'unavailable') {
        setRemoteMode('preview');
      }
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, [publicReadOnly, refreshSeq, tournamentSlug]);

  const clubSponsors = remoteMode === 'remote' ? remoteClub : previewClub;
  const tournamentSponsors = useMemo(
    () => (remoteMode === 'remote' ? remoteTournament : (previewTournamentByKey[scopeKey] ?? [])),
    [previewTournamentByKey, remoteMode, remoteTournament, scopeKey],
  );
  const visibilityOverrides = useMemo(
    () => (remoteMode === 'remote' ? remoteVisibility : (previewVisibilityByKey[scopeKey] ?? {})),
    [previewVisibilityByKey, remoteMode, remoteVisibility, scopeKey],
  );

  const activeSponsors = useMemo<PublicSponsor[]>(() => {
    if (publicReadOnly) {
      return [...(publicSponsors ?? [])];
    }
    const resolved = resolveActiveSponsors(clubSponsors, tournamentSponsors, visibilityOverrides);
    return resolved.length > 0 ? resolved : [...(publicSponsors ?? [])];
  }, [clubSponsors, publicReadOnly, publicSponsors, tournamentSponsors, visibilityOverrides]);

  const toggleVisibility = useCallback(
    async (sponsorId: string, visible: boolean) => {
      if (remoteMode === 'remote' && tournamentSlug && tournamentSlug !== 'torneio') {
        setRemoteVisibility((prev) => ({ ...prev, [sponsorId]: visible }));
        const res = await setTournamentSponsorVisibilityApi(tournamentSlug, sponsorId, visible);
        if (!res.ok) {
          void refresh();
        }
        return;
      }
      setPreviewVisibilityByKey((prev) => ({
        ...prev,
        [scopeKey]: { ...(prev[scopeKey] ?? {}), [sponsorId]: visible },
      }));
    },
    [refresh, remoteMode, scopeKey, tournamentSlug],
  );

  const addTournamentSponsor = useCallback(
    async (input: {
      name: string;
      tagline: string;
      linkUrl: string;
      file: File;
      prepared?: { blob: Blob; width: number; height: number; compressedBytes: number };
    }): Promise<{ ok: true } | { ok: false; message: string }> => {
      if (remoteMode === 'remote' && tournamentSlug && tournamentSlug !== 'torneio') {
        const res = await createSponsorWithUpload({
          scope: 'tournament',
          slug: tournamentSlug,
          name: input.name,
          tagline: input.tagline,
          linkUrl: input.linkUrl,
          file: input.file,
        });
        if (!res.ok) {
          return { ok: false, message: res.error };
        }
        setRemoteTournament((prev) => [...prev, res.sponsor]);
        setRemoteVisibility((prev) => ({ ...prev, [res.sponsor.id]: true }));
        return { ok: true };
      }
      if (!input.prepared) {
        return { ok: false, message: 'upload_failed' };
      }
      const created: ManagedSponsor = {
        id: `local-t-${Date.now()}`,
        scope: 'tournament',
        tournamentId: tournamentSlug,
        name: input.name,
        tagline: input.tagline || null,
        linkUrl: input.linkUrl ? sponsorHref(input.linkUrl) : null,
        url: URL.createObjectURL(input.prepared.blob),
        width: input.prepared.width,
        height: input.prepared.height,
        bytes: input.prepared.compressedBytes,
        sortOrder: (previewTournamentByKey[scopeKey] ?? []).length,
        defaultVisible: true,
        visibleForTournament: true,
        createdAt: new Date().toISOString(),
      };
      setPreviewTournamentByKey((prev) => ({
        ...prev,
        [scopeKey]: [...(prev[scopeKey] ?? []), created],
      }));
      return { ok: true };
    },
    [previewTournamentByKey, remoteMode, scopeKey, tournamentSlug],
  );

  const deleteTournamentSponsor = useCallback(
    async (sponsorId: string) => {
      if (remoteMode === 'remote' && tournamentSlug && tournamentSlug !== 'torneio') {
        const res = await deleteSponsorApi({ scope: 'tournament', slug: tournamentSlug, id: sponsorId });
        if (res.ok) {
          setRemoteTournament((prev) => prev.filter((item) => item.id !== sponsorId));
        }
        return;
      }
      setPreviewTournamentByKey((prev) => ({
        ...prev,
        [scopeKey]: (prev[scopeKey] ?? []).filter((item) => item.id !== sponsorId),
      }));
    },
    [remoteMode, scopeKey, tournamentSlug],
  );

  return {
    clubSponsors,
    tournamentSponsors,
    visibilityOverrides,
    activeSponsors,
    canAddTournamentSponsor: remoteMode === 'preview' || canManageRemoteTournament,
    previewClubSponsors: previewClub,
    setPreviewClubSponsors: setPreviewClub,
    refreshSponsors: refresh,
    toggleVisibility,
    addTournamentSponsor,
    deleteTournamentSponsor,
  };
}
