import type {
  AttemptRecord,
  MistakeCode,
  SkillDimension,
  SkillProfile,
  TargetCircuit,
  ValidationResult,
} from './types';

export const ALL_DIMENSIONS: readonly SkillDimension[] = [
  'series',
  'parallel',
  'polarity',
  'dividers',
  'multipin',
];

export const ALL_MISTAKE_CODES: readonly MistakeCode[] = [
  'SHORT_SAME_ROW',
  'POLARITY_REVERSED',
  'RAIL_SWAPPED',
  'MISSING_COMPONENT',
  'NET_MISMATCH',
];

export function createInitialSkillProfile(): SkillProfile {
  return {
    tier: 1,
    tierOverride: null,
    xp: 0,
    streak: 0,
    bestStreak: 0,
    totalAttempts: 0,
    totalSolved: 0,
    mastery: {
      series: 15,
      parallel: 0,
      polarity: 10,
      dividers: 0,
      multipin: 0,
    },
    mistakes: {
      SHORT_SAME_ROW: 0,
      POLARITY_REVERSED: 0,
      RAIL_SWAPPED: 0,
      MISSING_COMPONENT: 0,
      NET_MISMATCH: 0,
    },
  };
}

function clampMastery(val: number): number {
  return Math.max(0, Math.min(100, Math.round(val)));
}

/**
 * Computes the adaptive skill tier (1..4) from dimension mastery and total solves.
 */
export function computeAdaptiveTier(profile: SkillProfile): 1 | 2 | 3 | 4 {
  const { mastery, totalSolved } = profile;
  const tier1Ready = mastery.series >= 45 && mastery.polarity >= 40 && totalSolved >= 2;
  const tier2Ready =
    tier1Ready &&
    (mastery.parallel >= 45 || mastery.dividers >= 45) &&
    totalSolved >= 5;
  const tier3Ready =
    tier2Ready &&
    mastery.dividers >= 55 &&
    mastery.multipin >= 45 &&
    totalSolved >= 9;

  if (tier3Ready) return 4;
  if (tier2Ready) return 3;
  if (tier1Ready) return 2;
  return 1;
}

export function getEffectiveTier(profile: SkillProfile): 1 | 2 | 3 | 4 {
  return profile.tierOverride ?? profile.tier;
}

/**
 * Returns the weakest skill dimension (considering effective tier unlockability and mistake history).
 */
export function getWeakestDimension(profile: SkillProfile): SkillDimension {
  const effectiveTier = getEffectiveTier(profile);
  const available: SkillDimension[] =
    effectiveTier === 1
      ? ['series', 'polarity']
      : effectiveTier === 2
        ? ['series', 'polarity', 'parallel', 'dividers']
        : [...ALL_DIMENSIONS];

  // Bias score downward if user has high mistake counts associated with that dimension
  let weakest = available[0]!;
  let lowestScore = Infinity;

  for (const dim of available) {
    let score = profile.mastery[dim];
    if (dim === 'polarity') {
      score -= profile.mistakes.POLARITY_REVERSED * 8 + profile.mistakes.RAIL_SWAPPED * 6;
    } else if (dim === 'series') {
      score -= profile.mistakes.SHORT_SAME_ROW * 6;
    } else if (dim === 'multipin') {
      score -= profile.mistakes.SHORT_SAME_ROW * 4 + profile.mistakes.POLARITY_REVERSED * 4;
    } else if (dim === 'dividers' || dim === 'parallel') {
      score -= profile.mistakes.NET_MISMATCH * 3;
    }
    if (score < lowestScore) {
      lowestScore = score;
      weakest = dim;
    }
  }

  return weakest;
}

/**
 * Returns the mistake code with the highest recorded count (or null if none recorded yet).
 */
export function getTopMistake(profile: SkillProfile): MistakeCode | null {
  let top: MistakeCode | null = null;
  let maxCount = 0;
  for (const code of ALL_MISTAKE_CODES) {
    const count = profile.mistakes[code];
    if (count > maxCount) {
      maxCount = count;
      top = code;
    }
  }
  return top;
}

export interface ProgressionUpdate {
  profile: SkillProfile;
  attempt: AttemptRecord;
  tierUp: boolean;
}

/**
 * Updates SkillProfile and produces an AttemptRecord after a circuit validation check.
 */
export function applyAttemptOutcome(
  profile: SkillProfile,
  circuit: TargetCircuit,
  result: ValidationResult,
  usedHint: boolean,
  alreadySolvedThisCircuit: boolean,
): ProgressionUpdate {
  const uniqueErrors = Array.from(new Set(result.diagnostics.map((d) => d.code)));

  const attempt: AttemptRecord = {
    id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    timestamp: Date.now(),
    circuitId: circuit.id,
    templateId: circuit.templateId,
    tier: circuit.tier,
    dimensions: [...circuit.dimensions],
    passed: result.valid,
    errorCodes: uniqueErrors,
    usedHint,
  };

  const nextMastery: Record<SkillDimension, number> = { ...profile.mastery };
  const nextMistakes: Record<MistakeCode, number> = { ...profile.mistakes };

  let nextXp = profile.xp;
  let nextStreak = profile.streak;
  let nextBestStreak = profile.bestStreak;
  let nextTotalSolved = profile.totalSolved;

  if (result.valid) {
    if (!alreadySolvedThisCircuit) {
      nextStreak += 1;
      nextBestStreak = Math.max(nextBestStreak, nextStreak);
      nextTotalSolved += 1;

      const baseGain = usedHint ? 10 : 18;
      const tierBonus = circuit.tier * 4;
      nextXp += (usedHint ? 25 : 40) + circuit.tier * 15;

      for (const dim of circuit.dimensions) {
        nextMastery[dim] = clampMastery(nextMastery[dim] + baseGain + Math.floor(tierBonus / 2));
      }
    }
  } else {
    nextStreak = 0;
    for (const code of uniqueErrors) {
      nextMistakes[code] = (nextMistakes[code] ?? 0) + 1;
    }
    // Gentle mastery decay on relevant dimensions when specific errors occur
    if (uniqueErrors.includes('POLARITY_REVERSED') || uniqueErrors.includes('RAIL_SWAPPED')) {
      nextMastery.polarity = clampMastery(nextMastery.polarity - 5);
    }
    if (uniqueErrors.includes('SHORT_SAME_ROW')) {
      for (const dim of circuit.dimensions) {
        nextMastery[dim] = clampMastery(nextMastery[dim] - 3);
      }
    }
  }

  const draftProfile: SkillProfile = {
    ...profile,
    xp: nextXp,
    streak: nextStreak,
    bestStreak: nextBestStreak,
    totalAttempts: profile.totalAttempts + 1,
    totalSolved: nextTotalSolved,
    mastery: nextMastery,
    mistakes: nextMistakes,
  };

  const computedTier = computeAdaptiveTier(draftProfile);
  const tierUp = computedTier > profile.tier;
  draftProfile.tier = computedTier;

  return {
    profile: draftProfile,
    attempt,
    tierUp,
  };
}
