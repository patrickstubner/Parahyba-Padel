import { Fragment, useState, type CSSProperties, type ReactNode } from 'react';
import type { CopyBundle } from '../i18n.ts';
import type { AmericanoVariant } from '../engine/types.ts';
import type { MexicanoAlgo } from '../state/templates.ts';

const MEX_IDS: MexicanoAlgo[] = ['classic', 'rotation', 'swiss', 'elo', 'super8', 'rei', 'super_mexicano', 'team'];
const AM_IDS: AmericanoVariant[] = ['team', 'individual', 'mixed'];

type Tone = 'good' | 'bad' | 'neutral';
interface Detail {
  how: string[];
  example: string[];
  strength: string[];
  weakness: string[];
  gap: string;
}
type CompareRow = [label: string, ...cells: Array<[text: string, tone: Tone]>];

function algoName(copy: CopyBundle, algo: MexicanoAlgo): string {
  if (algo === 'classic') return copy.algoClassic;
  if (algo === 'rotation') return copy.algoRotation;
  if (algo === 'swiss') return copy.algoSwiss;
  if (algo === 'elo') return copy.algoElo;
  if (algo === 'super8') return copy.algoSuper8;
  if (algo === 'super_mexicano') return copy.algoSuperMexicano;
  if (algo === 'team') return copy.algoTeamMexicano;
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
      <button
        type="button"
        className="pp-pill pp-variant-info-btn"
        data-algo-info-btn="setup"
        onClick={onInfo}
        aria-label={copy.viAlgoInfoExplain}
        title={copy.viAlgoInfoExplain}
      >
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
      <button
        type="button"
        className="pp-pill pp-variant-info-btn"
        data-am-info-btn="setup"
        onClick={onInfo}
        aria-label={copy.viAmInfoExplain}
        title={copy.viAmInfoExplain}
      >
        i
      </button>
    </div>
  );
}

function mexDetails(copy: CopyBundle): Record<MexicanoAlgo, Detail> {
  return {
    classic: {
      how: [copy.mexClassicHow1, copy.mexClassicHow2, copy.mexClassicHow3],
      example: [copy.mexClassicExample1, copy.mexClassicExample2],
      strength: [copy.mexClassicStrength1, copy.mexClassicStrength2],
      weakness: [copy.mexClassicWeakness1, copy.mexClassicWeakness2],
      gap: copy.mexClassicGap,
    },
    rotation: {
      how: [copy.mexRotationHow1, copy.mexRotationHow2, copy.mexRotationHow3, copy.mexRotationHow4],
      example: [copy.mexRotationExample1, copy.mexRotationExample2],
      strength: [copy.mexRotationStrength1, copy.mexRotationStrength2],
      weakness: [copy.mexRotationWeakness1, copy.mexRotationWeakness2],
      gap: copy.mexRotationGap,
    },
    swiss: {
      how: [copy.mexSwissHow1, copy.mexSwissHow2, copy.mexSwissHow3],
      example: [copy.mexSwissExample1, copy.mexSwissExample2],
      strength: [copy.mexSwissStrength1, copy.mexSwissStrength2],
      weakness: [copy.mexSwissWeakness1, copy.mexSwissWeakness2],
      gap: copy.mexSwissGap,
    },
    elo: {
      how: [copy.mexEloHow1, copy.mexEloHow2, copy.mexEloHow3, copy.mexEloHow4],
      example: [copy.mexEloExample1, copy.mexEloExample2],
      strength: [copy.mexEloStrength1, copy.mexEloStrength2],
      weakness: [copy.mexEloWeakness1, copy.mexEloWeakness2],
      gap: copy.mexEloGap,
    },
    super8: {
      how: [copy.mexSuper8How1, copy.mexSuper8How2, copy.mexSuper8How3, copy.mexSuper8How4],
      example: [copy.mexSuper8Example1],
      strength: [copy.mexSuper8Strength1, copy.mexSuper8Strength2],
      weakness: [copy.mexSuper8Weakness1, copy.mexSuper8Weakness2],
      gap: copy.mexSuper8Gap,
    },
    rei: {
      how: [copy.mexReiHow1, copy.mexReiHow2, copy.mexReiHow3, copy.mexReiHow4],
      example: [copy.mexReiExample1],
      strength: [copy.mexReiStrength1, copy.mexReiStrength2],
      weakness: [copy.mexReiWeakness1, copy.mexReiWeakness2],
      gap: copy.mexReiGap,
    },
    super_mexicano: {
      how: [copy.mexSuperMexHow1, copy.mexSuperMexHow2, copy.mexSuperMexHow3, copy.mexSuperMexHow4],
      example: [copy.mexSuperMexExample1],
      strength: [copy.mexSuperMexStrength1, copy.mexSuperMexStrength2],
      weakness: [copy.mexSuperMexWeakness1, copy.mexSuperMexWeakness2],
      gap: copy.mexSuperMexGap,
    },
    team: {
      how: [copy.mexTeamHow1, copy.mexTeamHow2, copy.mexTeamHow3],
      example: [copy.mexTeamExample1],
      strength: [copy.mexTeamStrength1, copy.mexTeamStrength2],
      weakness: [copy.mexTeamWeakness1, copy.mexTeamWeakness2],
      gap: copy.mexTeamGap,
    },
  };
}

function amDetails(copy: CopyBundle): Record<AmericanoVariant, Detail> {
  return {
    team: {
      how: [copy.amTeamHow1, copy.amTeamHow2, copy.amTeamHow3],
      example: [copy.amTeamExample1],
      strength: [copy.amTeamStrength1, copy.amTeamStrength2],
      weakness: [copy.amTeamWeakness1, copy.amTeamWeakness2],
      gap: copy.amTeamGap,
    },
    individual: {
      how: [copy.amIndividualHow1, copy.amIndividualHow2, copy.amIndividualHow3],
      example: [copy.amIndividualExample1],
      strength: [copy.amIndividualStrength1, copy.amIndividualStrength2],
      weakness: [copy.amIndividualWeakness1, copy.amIndividualWeakness2],
      gap: copy.amIndividualGap,
    },
    mixed: {
      how: [copy.amMixedHow1, copy.amMixedHow2, copy.amMixedHow3],
      example: [copy.amMixedExample1],
      strength: [copy.amMixedStrength1, copy.amMixedStrength2],
      weakness: [copy.amMixedWeakness1, copy.amMixedWeakness2],
      gap: copy.amMixedGap,
    },
  };
}

/** Comparison rows with the badge tones of the prototype (column order = MEX_IDS). */
function mexCompareRows(copy: CopyBundle): CompareRow[] {
  return [
    [copy.mexCmpPartner, [copy.lvlLow, 'bad'], [copy.lvlVeryHigh, 'good'], [copy.lvlHigh, 'good'], [copy.lvlHigh, 'good'], [copy.lvlMax, 'neutral'], [copy.lvlMedium, 'neutral'], [copy.lvlLow, 'bad'], [copy.amFormatTeam, 'neutral']],
    [copy.mexCmpStartLuck, [copy.lvlLow, 'bad'], [copy.lvlMedium, 'neutral'], [copy.lvlHigh, 'good'], [copy.lvlHigh, 'good'], [copy.lvlHigh, 'good'], [copy.lvlHigh, 'good'], [copy.lvlMedium, 'neutral'], [copy.lvlHigh, 'good']],
    [copy.mexCmpClarity, [copy.lvlVeryHigh, 'good'], [copy.lvlMedium, 'neutral'], [copy.lvlMedium, 'neutral'], [copy.lvlLow, 'bad'], [copy.lvlVeryHigh, 'good'], [copy.lvlVeryHigh, 'good'], [copy.lvlVeryHigh, 'good'], [copy.lvlVeryHigh, 'good']],
    [copy.mexCmpTrueSkill, [copy.lvlMediumF, 'neutral'], [copy.lvlGood, 'good'], [copy.lvlGood, 'good'], [copy.lvlVeryGood, 'good'], [copy.lvlLowF, 'bad'], [copy.lvlGood, 'good'], [copy.lvlVeryGood, 'good'], [copy.lvlVeryGood, 'good']],
    [copy.mexCmpLargeGap, [copy.lvlSensitive, 'bad'], [copy.lvlSensitive, 'bad'], [copy.lvlGood, 'good'], [copy.lvlVeryGood, 'good'], [copy.lvlMediumF, 'neutral'], [copy.lvlGood, 'good'], [copy.lvlVeryGood, 'good'], [copy.lvlGood, 'good']],
    [copy.mexCmpSmallGap, [copy.lvlSolid, 'good'], [copy.lvlBest, 'good'], [copy.lvlGood, 'good'], [copy.lvlLittleBenefit, 'bad'], [copy.lvlVeryGood, 'good'], [copy.lvlVeryGood, 'good'], [copy.lvlGood, 'good'], [copy.lvlVeryGood, 'good']],
    [copy.mexCmpWhen, [copy.mexWhenClassic, 'neutral'], [copy.mexWhenRotation, 'neutral'], [copy.mexWhenSwiss, 'neutral'], [copy.mexWhenElo, 'neutral'], [copy.mexWhenSuper8, 'neutral'], [copy.mexWhenRei, 'neutral'], [copy.mexWhenSuperMex, 'neutral'], [copy.mexWhenTeam, 'neutral']],
  ];
}

/** Comparison rows with the badge tones of the prototype (column order = AM_IDS). */
function amCompareRows(copy: CopyBundle): CompareRow[] {
  return [
    [copy.amCmpFormat, [copy.amFormatTeam, 'neutral'], [copy.amFormatIndividual, 'neutral'], [copy.amFormatMixed, 'neutral']],
    [copy.amCmpFixedPlan, [copy.amPlanYesBerger, 'good'], [copy.lvlYes, 'good'], [copy.lvlYes, 'good']],
    [copy.mexCmpStartLuck, [copy.lvlHigh, 'good'], [copy.lvlHigh, 'good'], [copy.lvlHigh, 'good']],
    [copy.mexCmpClarity, [copy.lvlVeryHigh, 'good'], [copy.lvlVeryHigh, 'good'], [copy.lvlHigh, 'good']],
    [copy.mexCmpLargeGap, [copy.lvlMediumF, 'neutral'], [copy.lvlMediumF, 'neutral'], [copy.lvlVeryGood, 'good']],
    [copy.mexCmpSmallGap, [copy.lvlVeryGood, 'good'], [copy.lvlVeryGood, 'good'], [copy.lvlGood, 'good']],
    [copy.mexCmpWhen, [copy.amWhenTeam, 'neutral'], [copy.amWhenIndividual, 'neutral'], [copy.amWhenMixed, 'neutral']],
  ];
}

function badgeStyle(tone: Tone): CSSProperties {
  return {
    display: 'inline-block',
    padding: '1px 6px',
    borderRadius: 999,
    fontSize: 11,
    fontWeight: 800,
    whiteSpace: 'nowrap',
    color: tone === 'good' ? '#D8F028' : tone === 'bad' ? '#FF9B1A' : '#C9D8F5',
    background: tone === 'good' ? 'rgba(216, 240, 40, 0.12)' : tone === 'bad' ? 'rgba(247, 136, 18, 0.14)' : 'rgba(255,255,255,0.06)',
  };
}

const headingStyle: CSSProperties = { fontWeight: 900, color: '#FF9B1A', fontSize: 13, marginTop: 8 };
const paragraphStyle: CSSProperties = { fontSize: 12.5, color: '#E5F0FF', lineHeight: 1.45, overflowWrap: 'anywhere' };

function DetailBody({ copy, name, selected, detail, howTitle, prefix, extra }: {
  copy: CopyBundle;
  name: string;
  selected: boolean;
  detail: Detail;
  howTitle: string;
  prefix: 'algo' | 'am';
  extra?: ReactNode;
}) {
  return (
    <div {...{ ['data-' + prefix + '-info-body']: '1' }} style={{ marginTop: 4, minWidth: 0 }}>
      <div style={{ fontWeight: 900, fontSize: 14, marginTop: 6 }}>
        {name}
        {selected ? ' · ' + copy.viCurrentlySelected : ''}
      </div>
      <div style={headingStyle}>{howTitle}</div>
      {detail.how.map((text, index) => (
        <div key={index} style={paragraphStyle}>
          {text}
        </div>
      ))}
      <div style={headingStyle}>{copy.viShortExample}</div>
      {detail.example.map((text, index) => (
        <div key={index} style={paragraphStyle}>
          {text}
        </div>
      ))}
      <div {...{ ['data-' + prefix + '-strength']: "1" }} style={{ marginTop: 8, padding: '7px 9px', borderRadius: 10, border: '1.5px solid rgba(216, 240, 40, 0.6)', background: 'rgba(216, 240, 40, 0.08)' }}>
        <div style={{ fontWeight: 900, color: '#D8F028', fontSize: 12.5 }}>{copy.strengths}</div>
        {detail.strength.map((text, index) => (
          <div key={index} style={paragraphStyle}>
            {'• ' + text}
          </div>
        ))}
      </div>
      <div {...{ ['data-' + prefix + '-weakness']: "1" }} style={{ marginTop: 6, padding: '7px 9px', borderRadius: 10, border: '1.5px solid rgba(255, 155, 26, 0.7)', background: 'rgba(247, 136, 18, 0.1)' }}>
        <div style={{ fontWeight: 900, color: '#FF9B1A', fontSize: 12.5 }}>{copy.weaknesses}</div>
        {detail.weakness.map((text, index) => (
          <div key={index} style={paragraphStyle}>
            {'• ' + text}
          </div>
        ))}
      </div>
      <div {...{ ['data-' + prefix + '-gap']: "1" }} style={{ marginTop: 6, fontSize: 12.5, color: '#C9D8F5', lineHeight: 1.45, overflowWrap: 'anywhere' }}>
        {detail.gap}
      </div>
      {extra}
    </div>
  );
}

function CompareBody({ ids, names, rows, current, prefix, note }: {
  ids: string[];
  names: (id: string) => string;
  rows: CompareRow[];
  current: string;
  prefix: 'algo' | 'am';
  note?: string;
}) {
  return (
    <div {...{ ['data-' + prefix + '-compare']: "1" }} style={{ marginTop: 8, display: 'grid', gap: 8, minWidth: 0 }}>
      {ids.map((id, column) => (
        <div key={id} {...{ ['data-' + prefix + '-compare-card']: id }} style={{ border: '1px solid rgba(255,255,255,0.16)', borderRadius: 10, padding: '7px 9px', minWidth: 0 }}>
          <div style={{ fontWeight: 900, fontSize: 13, color: current === id ? '#D8F028' : '#FF9B1A', marginBottom: 4 }}>{names(id)}</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: '3px 8px', alignItems: 'center' }}>
            {rows.map((row) => {
              const cell = row[column + 1] as [string, Tone];
              return (
                <Fragment key={row[0]}>
                  <span style={{ fontSize: 12, color: '#C9D8F5', minWidth: 0, overflowWrap: 'anywhere' }}>{row[0]}</span>
                  <span data-compare-badge={cell[1]} style={badgeStyle(cell[1])}>
                    {cell[0]}
                  </span>
                </Fragment>
              );
            })}
          </div>
        </div>
      ))}
      {note ? <div style={{ fontSize: 12, color: '#C9D8F5', lineHeight: 1.45 }}>{note}</div> : null}
    </div>
  );
}

const boxStyle: CSSProperties = {
  marginTop: 12,
  marginBottom: 10,
  padding: '10px 12px',
  borderRadius: 12,
  border: '1.5px solid rgba(255, 155, 26, 0.7)',
  background: 'rgba(7, 25, 71, 0.95)',
  minWidth: 0,
  maxWidth: '100%',
  overflowWrap: 'anywhere',
};

function InfoHeader({ title, onClose, closeLabel, prefix }: { title: string; onClose: () => void; closeLabel: string; prefix: 'algo' | 'am' }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
      <div style={{ fontWeight: 900, fontSize: 14, color: '#FF9B1A' }}>{title}</div>
      <button
        type="button"
        className="pp-variant-info-close"
        {...{ ['data-' + prefix + '-info-close']: "1" }}
        onClick={onClose}
        aria-label={closeLabel}
      >
        ×
      </button>
    </div>
  );
}

export interface EloGroup {
  label: string;
  rows: Array<{ id: string; name: string; rating: number }>;
}

export function AlgoInfo({ copy, current, onClose, eloGroups }: { copy: CopyBundle; current: MexicanoAlgo; onClose: () => void; eloGroups?: EloGroup[] }) {
  const [tab, setTab] = useState<MexicanoAlgo | 'compare'>(current);
  const [eloListOpen, setEloListOpen] = useState(false);
  const details = mexDetails(copy);
  return (
    <div data-algo-info="1" role="dialog" aria-label={copy.algoInfoTitle} style={boxStyle}>
      <InfoHeader title={copy.algoInfoTitle} onClose={onClose} closeLabel={copy.close} prefix="algo" />
      <div className="pp-pills" data-algo-info-tabs="1" style={{ marginTop: 6 }}>
        {[...MEX_IDS, 'compare' as const].map((item) => (
          <button
            key={item}
            type="button"
            data-algo-info-tab={item}
            aria-pressed={tab === item}
            className={tab === item ? 'pp-pill is-active' : 'pp-pill'}
            onClick={() => setTab(item)}
          >
            {item === 'compare' ? copy.compare : algoName(copy, item)}
          </button>
        ))}
      </div>
      {tab !== 'compare' ? (
        <div data-algo-info-variant={tab}>
          <DetailBody
            copy={copy}
            name={algoName(copy, tab)}
            selected={current === tab}
            detail={details[tab]}
            howTitle={copy.viHowPaired}
            prefix="algo"
            extra={
              <>
                <div style={{ marginTop: 6, fontSize: 12, color: '#C9D8F5', lineHeight: 1.45 }}>{copy.viHonestNote}</div>
                {tab === 'elo' && eloGroups && eloGroups.length > 0 ? (
                  <div style={{ marginTop: 8 }}>
                    <button
                      type="button"
                      className="pp-pill"
                      data-elo-toggle="1"
                      aria-expanded={eloListOpen}
                      onClick={() => setEloListOpen((open) => !open)}
                      style={{ padding: '5px 10px', fontSize: 12, minHeight: 32 }}
                    >
                      {copy.viShowRatings + (eloListOpen ? ' ▲' : ' ▼')}
                    </button>
                    {eloListOpen ? (
                      <div data-elo-list="1" style={{ marginTop: 6, display: 'grid', gap: 6 }}>
                        {eloGroups.map((group) => (
                          <div key={group.label || 'all'} style={{ fontSize: 12.5 }}>
                            {group.label ? <div style={{ fontWeight: 800, color: '#FF9B1A' }}>{group.label}</div> : null}
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '3px 10px' }}>
                              {group.rows.map((row) => (
                                <span key={row.id} data-elo-player={row.id} style={{ whiteSpace: 'nowrap' }}>
                                  {row.name + ' ' + row.rating}
                                </span>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </>
            }
          />
        </div>
      ) : (
        <CompareBody
          ids={MEX_IDS}
          names={(id) => algoName(copy, id as MexicanoAlgo)}
          rows={mexCompareRows(copy)}
          current={current}
          prefix="algo"
          note={copy.viCompareNote}
        />
      )}
      <button type="button" className="pp-pill" data-algo-info-close-bottom="1" onClick={onClose} style={{ marginTop: 10 }}>
        {copy.close}
      </button>
    </div>
  );
}

export function AmInfo({ copy, current, onClose }: { copy: CopyBundle; current: AmericanoVariant; onClose: () => void }) {
  const [tab, setTab] = useState<AmericanoVariant | 'compare'>(current);
  const details = amDetails(copy);
  return (
    <div data-am-info="1" role="dialog" aria-label={copy.amInfoTitle} style={boxStyle}>
      <InfoHeader title={copy.amInfoTitle} onClose={onClose} closeLabel={copy.close} prefix="am" />
      <div className="pp-pills" data-am-info-tabs="1" style={{ marginTop: 6 }}>
        {[...AM_IDS, 'compare' as const].map((item) => (
          <button
            key={item}
            type="button"
            data-am-info-tab={item}
            aria-pressed={tab === item}
            className={tab === item ? 'pp-pill is-active' : 'pp-pill'}
            onClick={() => setTab(item)}
          >
            {item === 'compare' ? copy.compare : amName(copy, item)}
          </button>
        ))}
      </div>
      {tab !== 'compare' ? (
        <div data-am-info-body={tab}>
          <DetailBody copy={copy} name={amName(copy, tab)} selected={current === tab} detail={details[tab]} howTitle={copy.viHowPairedScored} prefix="am" />
        </div>
      ) : (
        <CompareBody ids={AM_IDS} names={(id) => amName(copy, id as AmericanoVariant)} rows={amCompareRows(copy)} current={current} prefix="am" />
      )}
      <button type="button" className="pp-pill" data-am-info-close-bottom="1" onClick={onClose} style={{ marginTop: 10 }}>
        {copy.close}
      </button>
    </div>
  );
}

export { algoName, amName };
