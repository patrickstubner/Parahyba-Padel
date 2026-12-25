import type { CopyBundle } from '../i18n.ts';

interface OnlineStatusProps {
  copy: CopyBundle;
  online: boolean;
  pendingCount: number;
  onSyncNow: () => void;
}

export function OnlineStatus({ copy, online, pendingCount, onSyncNow }: OnlineStatusProps) {
  const pendingLabel = pendingCount > 0 ? `${pendingCount}${copy.pendingSuffix}` : '';
  const label = online
    ? pendingCount > 0
      ? `${copy.onlinePendingPrefix}${pendingLabel}`
      : copy.onlineSynced
    : `${copy.offlinePendingPrefix}${pendingCount}${copy.pendingSuffix}`;
  const showSync = !online || pendingCount > 0;

  return (
    <div className="pp-online" data-offline-indicator={online ? undefined : '1'} data-sync-status="1">
      <span className="pp-online-label">
        <span className={online ? 'pp-online-dot is-online' : 'pp-online-dot is-offline'} />
        {label}
      </span>
      {showSync ? (
        <button type="button" className="pp-online-sync" onClick={onSyncNow}>
          {copy.syncNow}
        </button>
      ) : null}
    </div>
  );
}
