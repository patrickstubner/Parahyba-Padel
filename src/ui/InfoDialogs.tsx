import { useState } from 'react';
import type { CopyBundle, Locale } from '../i18n.ts';
import { tx } from '../i18n.ts';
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

export function AlgoInfo({ copy, locale, current, onClose }: { copy: CopyBundle; locale: Locale; current: MexicanoAlgo; onClose: () => void }) {
  const [tab, setTab] = useState<MexicanoAlgo | 'compare'>(current);
  return (
    <div data-algo-info="1" role="dialog" aria-label={tx(locale, 'Mexicano-Logik erklärt', 'Lógica Mexicano explicada')} style={{ marginTop: 12, padding: '10px 12px', borderRadius: 12, border: '1.5px solid rgba(255, 155, 26, 0.7)', background: 'rgba(7, 25, 71, 0.95)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <div style={{ fontWeight: 900, color: '#FF9B1A' }}>{tx(locale, 'Mexicano-Logik erklärt', 'Lógica Mexicano explicada')}</div>
        <button type="button" data-algo-info-close="1" onClick={onClose} aria-label={copy.close}>
          ×
        </button>
      </div>
      <div className="pp-pills" data-algo-info-tabs="1" style={{ marginTop: 6 }}>
        {[...MEX_IDS, 'compare' as const].map((item) => (
          <button key={item} type="button" className={tab === item ? 'pp-pill is-active' : 'pp-pill'} onClick={() => setTab(item)}>
            {item === 'compare' ? tx(locale, 'Vergleich', 'Comparação') : algoName(copy, item)}
          </button>
        ))}
      </div>
      {tab !== 'compare' ? (
        <div data-algo-info-body={tab} style={{ marginTop: 8, fontSize: 12.5, lineHeight: 1.45 }}>
          <div style={{ fontWeight: 900 }}>{algoName(copy, tab)}</div>
          <p>
            {tab === 'classic'
              ? tx(locale, 'Auf jedem Platz spielen Rang 1 + 4 gegen Rang 2 + 3.', 'Em cada quadra jogam o 1º + 4º contra o 2º + 3º.')
              : tab === 'elo'
                ? tx(locale, 'Im Hintergrund erhält jeder Spieler ein Rating, Startwert 1000.', 'Em segundo plano cada jogador recebe um rating, valor inicial 1000.')
                : tx(locale, 'Die Paarung folgt der gewählten Mexicano-Logik und der aktuellen Tabelle.', 'O pareamento segue a lógica Mexicano escolhida e a classificação atual.')}
          </p>
          <div data-algo-strength="1" style={{ padding: 8, borderRadius: 10, border: '1.5px solid rgba(216, 240, 40, 0.6)' }}>
            {tx(locale, 'Stärken', 'Pontos fortes')}
          </div>
          <div data-algo-weakness="1" style={{ marginTop: 6, padding: 8, borderRadius: 10, border: '1.5px solid rgba(255, 155, 26, 0.7)' }}>
            {tx(locale, 'Schwächen', 'Pontos fracos')}
          </div>
        </div>
      ) : (
        <div data-algo-compare="1" className="pp-hint" style={{ marginTop: 8 }}>
          {tx(locale, 'Vergleich der Mexicano-Varianten.', 'Comparação das variantes Mexicano.')}
        </div>
      )}
      <button type="button" className="pp-pill" data-algo-info-close-bottom="1" onClick={onClose} style={{ marginTop: 10 }}>
        {copy.close}
      </button>
    </div>
  );
}

export function AmInfo({ copy, locale, current, onClose }: { copy: CopyBundle; locale: Locale; current: AmericanoVariant; onClose: () => void }) {
  const [tab, setTab] = useState<AmericanoVariant | 'compare'>(current);
  return (
    <div data-am-info="1" role="dialog" style={{ marginTop: 12, padding: '10px 12px', borderRadius: 12, border: '1.5px solid rgba(255, 155, 26, 0.7)', background: 'rgba(7, 25, 71, 0.95)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <div style={{ fontWeight: 900, color: '#FF9B1A' }}>{tx(locale, 'Americano-Varianten erklärt', 'Variantes Americano explicadas')}</div>
        <button type="button" data-am-info-close="1" onClick={onClose} aria-label={copy.close}>
          ×
        </button>
      </div>
      <div className="pp-pills" style={{ marginTop: 6 }}>
        {[...AM_IDS, 'compare' as const].map((item) => (
          <button key={item} type="button" className={tab === item ? 'pp-pill is-active' : 'pp-pill'} onClick={() => setTab(item)}>
            {item === 'compare' ? tx(locale, 'Vergleich', 'Comparação') : amName(copy, item)}
          </button>
        ))}
      </div>
      <p className="pp-hint">
        {tab === 'team'
          ? tx(locale, 'Feste Paare spielen das ganze Turnier zusammen.', 'Duplas fixas jogam o torneio inteiro juntas.')
          : tab === 'mixed'
            ? tx(locale, 'Jedes Team besteht aus Topf A und Topf B.', 'Cada dupla tem um jogador do Pote A e um do Pote B.')
            : tx(locale, 'Die Partner wechseln nach festem Plan.', 'Os parceiros mudam conforme o plano fixo.')}
      </p>
      <button type="button" className="pp-pill" onClick={onClose}>
        {copy.close}
      </button>
    </div>
  );
}

export { algoName, amName };
