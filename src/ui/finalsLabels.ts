import type { AmericanoFinalsMode, KnockoutStage } from '../engine/types.ts';
import type { CopyBundle } from '../i18n.ts';

export function finalsModeLabel(copy: CopyBundle, mode: AmericanoFinalsMode): string {
  switch (mode) {
    case 'final_only':
      return copy.finalsModeFinalOnly;
    case 'all_placements':
      return copy.finalsModeAllPlacements;
    case 'semifinals_final':
      return copy.finalsModeSemifinals;
    case 'quarterfinals_final':
      return copy.finalsModeQuarterfinals;
    case 'round_of_16_final':
      return copy.finalsModeRoundOf16;
    case 'round_of_32_final':
      return copy.finalsModeRoundOf32;
  }
}

export function knockoutStageLabel(copy: CopyBundle, stage: KnockoutStage, placementRank?: number): string {
  switch (stage) {
    case 'round_of_32':
      return copy.stageRoundOf32;
    case 'round_of_16':
      return copy.stageRoundOf16;
    case 'quarterfinal':
      return copy.stageQuarterfinal;
    case 'semifinal':
      return copy.stageSemifinal;
    case 'third_place':
      return copy.stageThirdPlace;
    case 'final':
      return copy.stageFinal;
    case 'placement': {
      const rank = placementRank ?? 5;
      return copy.stagePlacement.replace('{a}', String(rank)).replace('{b}', String(rank + 1));
    }
  }
}
