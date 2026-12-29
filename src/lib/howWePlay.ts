import type { CopyBundle } from '../i18n.ts';
import type { TournamentConfig } from '../engine/types.ts';

/** Active pairing variant of a tournament, as shown in the "How we play here" card. */
export type HowWePlayVariant =
  | 'ranked'
  | 'balanced'
  | 'rematch_avoidance'
  | 'court_priority'
  | 'super8'
  | 'super_mexicano'
  | 'mexicano_team'
  | 'random'
  | 'elo'
  | 'team'
  | 'individual'
  | 'mixed';

export interface HowWePlayRules {
  variant: HowWePlayVariant;
  /** Format name plus variant name, e.g. "Mexicano · Swiss mix". */
  title: string;
  /** Variant-specific pairing rules, consistent with the variant info dialogs. */
  lines: string[];
}

type VariantConfig = Pick<TournamentConfig, 'format' | 'americanoVariant' | 'mexicanoOption' | 'useElo'>;

/**
 * Resolves the active variant. Mirrors the engine: Super 8 and random pairings ignore the Elo
 * rating, otherwise an enabled Elo rating decides the pairings.
 */
export function howWePlayVariant(config: VariantConfig): HowWePlayVariant {
  if (config.format === 'americano') {
    if (config.americanoVariant === 'individual') return 'individual';
    if (config.americanoVariant === 'mixed') return 'mixed';
    return 'team';
  }
  if (config.mexicanoOption === 'super8') return 'super8';
  if (config.mexicanoOption === 'random') return 'random';
  if (config.useElo) return 'elo';
  if (config.mexicanoOption === 'rematch_avoidance') return 'rematch_avoidance';
  if (config.mexicanoOption === 'balanced') return 'balanced';
  if (config.mexicanoOption === 'court_priority') return 'court_priority';
  if (config.mexicanoOption === 'super_mexicano') return 'super_mexicano';
  if (config.mexicanoOption === 'team') return 'mexicano_team';
  return 'ranked';
}

export function howWePlayRules(copy: CopyBundle, config: VariantConfig): HowWePlayRules {
  const variant = howWePlayVariant(config);
  const americano = config.format === 'americano';
  const formatName = americano ? 'Americano' : 'Mexicano';
  let variantName: string;
  let lines: string[];
  switch (variant) {
    case 'team':
      variantName = copy.teamAmericano;
      lines = [copy.amTeamHow1, copy.amTeamHow2, copy.amTeamHow3];
      break;
    case 'individual':
      variantName = copy.individualAmericano;
      lines = [copy.amIndividualHow1, copy.amIndividualHow2, copy.amIndividualHow3];
      break;
    case 'mixed':
      variantName = copy.mixedAmericano;
      lines = [copy.amMixedHow1, copy.amMixedHow2, copy.amMixedHow3];
      break;
    case 'super8':
      variantName = copy.algoSuper8;
      lines = [copy.mexSuper8How1, copy.mexSuper8How2, copy.mexSuper8How3];
      break;
    case 'super_mexicano':
      variantName = copy.algoSuperMexicano;
      lines = [copy.mexSuperMexHow1, copy.mexSuperMexHow2, copy.mexSuperMexHow3, copy.mexSuperMexHow4];
      break;
    case 'mexicano_team':
      variantName = copy.algoTeamMexicano;
      lines = [copy.mexTeamHow1, copy.mexTeamHow2, copy.mexTeamHow3];
      break;
    case 'random':
      variantName = copy.rulesRandomName;
      lines = [copy.rulesRandomHow1, copy.rulesRandomHow2];
      break;
    case 'elo':
      variantName = copy.algoElo;
      lines = [copy.mexEloHow1, copy.mexEloHow2, copy.mexEloHow3, copy.rulesEloHidden, copy.rulesMexFairness];
      break;
    case 'rematch_avoidance':
      variantName = copy.algoRotation;
      lines = [copy.mexRotationHow1, copy.mexRotationHow2, copy.mexRotationHow3];
      break;
    case 'balanced':
      variantName = copy.algoSwiss;
      lines = [copy.mexSwissHow1, copy.mexSwissHow2, copy.mexSwissHow3];
      break;
    case 'court_priority':
      variantName = copy.algoRei;
      lines = [copy.mexReiHow1, copy.mexReiHow2, copy.mexReiHow3, copy.mexReiHow4];
      break;
    default:
      variantName = copy.algoClassic;
      lines = [copy.mexClassicHow1, copy.mexClassicHow2, copy.mexClassicHow3];
      break;
  }
  if (!americano) {
    if (variant !== 'elo' && variant !== 'super8' && variant !== 'court_priority') {
      lines = [...lines, copy.rulesMexFairness];
    }
    if (variant !== 'super8' && variant !== 'random') {
      lines = [...lines, copy.rulesMexRandom.replace('Random', copy.randomBadge)];
    }
  }
  return { variant, title: formatName + ' · ' + variantName, lines };
}
