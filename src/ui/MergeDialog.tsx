import { groupDisplayName } from '../lib/groupDisplayName.ts';
import type { CopyBundle } from '../i18n.ts';
import { GroupColorDot } from './GroupBadge.tsx';
import { groupColorOf } from '../lib/groupColors.ts';
import { activeGroups } from '../state/draftOps.ts';
import type { SetupDraft } from '../state/templates.ts';

interface MergeDialogProps {
  copy: CopyBundle;
  draft: SetupDraft;
  selected: string[];
  mergeName: string;
  onToggle: (id: string) => void;
  onToggleAll: () => void;
  onName: (value: string) => void;
  onConfirm: () => void;
  onWithout: () => void;
  onClose: () => void;
}

export function MergeDialog({
  copy,
  draft,
  selected,
  mergeName,
  onToggle,
  onToggleAll,
  onName,
  onConfirm,
  onWithout,
  onClose,
}: MergeDialogProps) {
  const groups = activeGroups(draft);
  const sizeOf = (id: string) => draft.players.filter((player) => player.groupId === id).length;
  const small = groups.filter((group) => sizeOf(group.id) < 4);
  const big = groups.filter((group) => sizeOf(group.id) >= 4);
  const sel = groups.filter((group) => selected.includes(group.id));
  const allSel = sel.length === groups.length && groups.length >= 2;
  const total = sel.reduce((sum, group) => sum + sizeOf(group.id), 0);
  const remainingAfter = groups.length - sel.length + 1;
  const showName = sel.length >= 2 && !allSel && remainingAfter >= 2;
  const suggested = sel.map((group) => group.name).join(' / ');
  const canMerge = sel.length >= 2 && total >= 4;
  const stillSmall = sel.length >= 2 && groups.some((group) => !selected.includes(group.id) && sizeOf(group.id) < 4);
  const allChecked = groups.length > 0 && groups.every((group) => selected.includes(group.id));
  const smallText = small.map((group) => `${groupDisplayName(group, copy)} (${sizeOf(group.id)})`).join(', ');
  const withoutLabel =
    small.length === 1 ? `${copy.mergeWithoutOne}${small[0] ? groupDisplayName(small[0], copy) : ''}` : `${copy.mergeWithoutMany}${small.length}`;

  return (
    <div data-merge-dialog="1" role="dialog" aria-label={copy.mergeTitle} style={{ position: 'relative', marginBottom: 10, padding: 12, borderRadius: 14, border: '2px solid #FF9B1A', background: '#0A1F56' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
        <div style={{ fontSize: 16, fontWeight: 900, color: '#FF9B1A' }}>{copy.mergeTitle}</div>
        <button type="button" data-merge-close="1" onClick={onClose} aria-label={copy.close} style={{ width: 36, height: 36, borderRadius: 10, background: 'rgba(255,255,255,0.08)', border: 'none', color: '#fff' }}>
          ×
        </button>
      </div>
      <div className="pp-hint" style={{ margin: '4px 0 10px' }}>
        {copy.mergeSmall}
        {smallText}
      </div>
      <button type="button" className="pp-pill" data-merge-all="1" onClick={onToggleAll} style={{ width: '100%', minHeight: 46, marginBottom: 8, border: '1.5px solid #D8F028', color: '#D8F028' }}>
        {(allChecked ? '✓ ' : '') + copy.mergeAll}
      </button>
      <div style={{ display: 'grid', gap: 6 }}>
        {groups.map((group) => {
          const count = sizeOf(group.id);
          const checked = selected.includes(group.id);
          return (
            <label key={group.id} style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 44, padding: '2px 10px', borderRadius: 10, background: checked ? 'rgba(247, 136, 18, 0.16)' : 'rgba(255,255,255,0.04)', border: checked ? '2px solid #F78812' : '1.5px solid rgba(201, 216, 245, 0.3)' }}>
              <input type="checkbox" checked={checked} onChange={() => onToggle(group.id)} aria-label={groupDisplayName(group, copy)} />
              <span style={{ fontWeight: 800, color: count < 4 ? '#FF9B1A' : '#fff' }}>
                <GroupColorDot color={groupColorOf(groups, group.id)} />
                {groupDisplayName(group, copy)} · {count} {count === 1 ? copy.playerWord : copy.playersWord}
              </span>
            </label>
          );
        })}
      </div>
      {showName ? (
        <div style={{ marginTop: 10 }}>
          <div className="pp-label">{copy.mergeName}</div>
          <input className="pp-input" data-merge-name="1" value={mergeName || suggested} onChange={(event) => onName(event.target.value)} aria-label={copy.mergeName} />
        </div>
      ) : null}
      {allSel ? <div className="pp-hint" style={{ marginTop: 10, color: '#D8F028' }}>{copy.mergeAllHint}</div> : null}
      <div style={{ display: 'grid', gap: 8, marginTop: 12 }}>
        <button type="button" className="pp-btn" data-merge-confirm="1" disabled={!canMerge} onClick={onConfirm}>
          {stillSmall ? copy.mergeSelected : copy.mergeStart}
        </button>
        {!canMerge ? (
          <div className="pp-alert" style={{ marginBottom: 0, textAlign: 'center' }}>
            {sel.length < 2 ? copy.mergeNeedTwo : `${copy.mergeNeedPlayers}${4 - total}`}
          </div>
        ) : null}
        {big.length > 0 && small.length > 0 ? (
          <button type="button" className="pp-pill" data-merge-without="1" onClick={onWithout} style={{ minHeight: 46, border: '1.5px solid #FF9B1A', color: '#FFD08A' }}>
            {withoutLabel}
          </button>
        ) : null}
        <button type="button" className="pp-pill" data-merge-cancel="1" onClick={onClose}>
          {copy.cancel}
        </button>
      </div>
    </div>
  );
}
