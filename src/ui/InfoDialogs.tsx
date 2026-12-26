import { useState } from 'react';
import type { CopyBundle } from '../i18n.ts';
import type { AmericanoVariant } from '../engine/types.ts';
import type { MexicanoAlgo } from '../state/templates.ts';

const MEX_IDS: MexicanoAlgo[] = ['classic', 'rotation', 'swiss', 'elo', 'super8', 'rei'];
const AM_IDS: AmericanoVariant[] = ['team', 'individual', 'mixed'];

function algoName(copy: CopyBundle, algo: MexicanoAlgo): string {
  if (algo === 'classic') return copy.algoClassic;
  if (algo === 'rotation') return copy.algoRotation;
  if (algo === 'swiss') return copy.algoSwiss;
  if (algo === 'elo') return copy.algoElo;
  if (algo === 'super8') return copy.algoSuper8;
  return copy.algoRei;
}

function amName(copy: CopyBundle, variant: AmericanoVariant): string {
  if (variant === 'team') return copy.teamAmericano;
  if (variant === 'individual') return copy.individualAmericano;
  return copy.mixedAmericano;
}

export function AlgoChips({
  copy,
  value,
  onChange,
  onInfo,
}: {
  copy: CopyBundle;
  value: MexicanoAlgo;
  onChange: (algo: MexicanoAlgo) => void;
  onInfo: () => void;
}) {
  return (
    <div className="pp-pills" data-algo-chips="setup">
      {MEX_IDS.map((algo) => (
        <button key={algo} type="button" data-algo-option={algo} className={value === algo ? 'pp-pill is-active' : 'pp-pill'} onClick={() => onChange(algo)}>
          {algoName(copy, algo)}
        </button>
      ))}
      <button type="button" className="pp-pill" data-algo-info-btn="setup" onClick={onInfo} aria-label="i" style={{ width: 36, height: 36, padding: 0, fontStyle: 'italic', fontWeight: 900 }}>
        i
      </button>
    </div>
  );
}

export function AmChips({
  copy,
  value,
  onChange,
  onInfo,
}: {
  copy: CopyBundle;
  value: AmericanoVariant;
  onChange: (variant: AmericanoVariant) => void;
  onInfo: () => void;
}) {
  return (
    <div className="pp-pills" data-am-chips="setup">
      {AM_IDS.map((variant) => (
        <button key={variant} type="button" data-am-option={variant} className={value === variant ? 'pp-pill is-active' : 'pp-pill'} onClick={() => onChange(variant)}>
          {amName(copy, variant)}
        </button>
      ))}
      <button type="button" className="pp-pill" data-am-info-btn="setup" onClick={onInfo} aria-label="i">
        i
      </button>
    </div>
  );
}

export function AlgoInfo({ copy, current, onClose }: { copy: CopyBundle; current: MexicanoAlgo; onClose: () => void }) {
  const [tab, setTab] = useState<MexicanoAlgo | 'compare'>(current);
  return (
    <div data-algo-info="1" role="dialog" aria-label={copy.algoInfoTitle} style={{ marginTop: 12, padding: '10px 12px', borderRadius: 12, border: '1.5px solid rgba(255, 155, 26, 0.7)', background: 'rgba(7, 25, 71, 0.95)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <div style={{ fontWeight: 900, color: '#FF9B1A' }}>{copy.algoInfoTitle}</div>
        <button type="button" data-algo-info-close="1" onClick={onClose} aria-label={copy.close}>
          ×
        </button>
      </div>
      <div className="pp-pills" data-algo-info-tabs="1" style={{ marginTop: 6 }}>
        {[...MEX_IDS, 'compare' as const].map((item) => (
          <button key={item} type="button" className={tab === item ? 'pp-pill is-active' : 'pp-pill'} onClick={() => setTab(item)}>
            {item === 'compare' ? copy.compare : algoName(copy, item)}
          </button>
        ))}
      </div>
      {tab !== 'compare' ? (
        <div data-algo-info-body={tab} style={{ marginTop: 8, fontSize: 12.5, lineHeight: 1.45 }}>
          <div style={{ fontWeight: 900 }}>{algoName(copy, tab)}</div>
          <p>
            {tab === 'classic'
              ? copy.algoClassicBody
              : tab === 'elo'
                ? copy.algoEloBody
                : copy.algoOtherBody}
          </p>
          <div data-algo-strength="1" style={{ padding: 8, borderRadius: 10, border: '1.5px solid rgba(216, 240, 40, 0.6)' }}>
            {copy.strengths}
          </div>
          <div data-algo-weakness="1" style={{ marginTop: 6, padding: 8, borderRadius: 10, border: '1.5px solid rgba(255, 155, 26, 0.7)' }}>
            {copy.weaknesses}
          </div>
        </div>
      ) : (
        <div data-algo-compare="1" className="pp-hint" style={{ marginTop: 8 }}>
          {copy.algoCompareBody}
        </div>
      )}
      <button type="button" className="pp-pill" data-algo-info-close-bottom="1" onClick={onClose} style={{ marginTop: 10 }}>
        {copy.close}
      </button>
    </div>
  );
}

export function AmInfo({ copy, current, onClose }: { copy: CopyBundle; current: AmericanoVariant; onClose: () => void }) {
  const [tab, setTab] = useState<AmericanoVariant | 'compare'>(current);
  return (
    <div data-am-info="1" role="dialog" style={{ marginTop: 12, padding: '10px 12px', borderRadius: 12, border: '1.5px solid rgba(255, 155, 26, 0.7)', background: 'rgba(7, 25, 71, 0.95)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <div style={{ fontWeight: 900, color: '#FF9B1A' }}>{copy.amInfoTitle}</div>
        <button type="button" data-am-info-close="1" onClick={onClose} aria-label={copy.close}>
          ×
        </button>
      </div>
      <div className="pp-pills" style={{ marginTop: 6 }}>
        {[...AM_IDS, 'compare' as const].map((item) => (
          <button key={item} type="button" className={tab === item ? 'pp-pill is-active' : 'pp-pill'} onClick={() => setTab(item)}>
            {item === 'compare' ? copy.compare : amName(copy, item)}
          </button>
        ))}
      </div>
      <p className="pp-hint">
        {tab === 'team'
          ? copy.amTeamBody
          : tab === 'mixed'
            ? copy.amMixedBody
            : copy.amIndividualBody}
      </p>
      <button type="button" className="pp-pill" onClick={onClose}>
        {copy.close}
      </button>
    </div>
  );
}

export { algoName, amName };
