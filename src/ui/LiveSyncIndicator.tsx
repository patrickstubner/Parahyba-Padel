import type { CopyBundle } from '../i18n.ts';
import type { LiveSyncStatus } from '../lib/liveSync.ts';

interface LiveSyncIndicatorProps {
  copy: CopyBundle;
  status: LiveSyncStatus;
}

function labelFor(copy: CopyBundle, status: LiveSyncStatus): string {
  if (status === 'live') {
    return copy.liveSyncLive;
  }
  if (status === 'reconnecting') {
    return copy.liveSyncReconnecting;
  }
  return copy.liveSyncPolling;
}

function colorFor(status: LiveSyncStatus): string {
  if (status === 'live') {
    return '#D8F028';
  }
  if (status === 'reconnecting') {
    return '#FF9B1A';
  }
  return '#C9D8F5';
}

export function LiveSyncIndicator({ copy, status }: LiveSyncIndicatorProps) {
  if (status === 'idle') {
    return null;
  }
  return (
    <span
      data-live-sync={status}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 7,
        fontSize: 12,
        fontWeight: 800,
        color: '#C9D8F5',
        whiteSpace: 'nowrap',
      }}
    >
      <span
        aria-hidden="true"
        style={{ width: 8, height: 8, borderRadius: 999, background: colorFor(status), display: 'inline-block', flexShrink: 0 }}
      />
      <span className="pp-live-sync-label">{labelFor(copy, status)}</span>
    </span>
  );
}
