/*
 * Painter's-vocabulary feedback generator for color-match.
 *
 * Replaces the older `suggestHintForMix` (which used the word "deepen" /
 * "overshot" / "enrich"). The vocabulary here is the one painters
 * actually use — value, hue, tone — drawn from Mark Carder's five-color
 * teaching framework:
 *
 *   Value  — lightness ↔ darkness (the most important axis; tightest tolerance)
 *   Hue    — the six-question wheel (yellow / green / blue / purple / red / orange)
 *   Tone   — saturation ↔ muting (chroma)
 *
 * The output also progresses with player experience (tracked as
 * mixesCompleted on ColorMatchState):
 *
 *   Beginner   (1–15 mixes)   simplest verb only: "darken it"
 *   Intermediate (16–50)      painter term + pigment family: "darker — burnt umber"
 *   Advanced   (51+)           pigment + reasoning: "burnt umber darkens without cooling"
 *
 * The tier change is silent — no UI badge — but the hints sharpen.
 *
 * Threshold + priority tuning (vs the pre-PR-2 generator):
 *   - L-axis trigger lowered from 4 ΔL → 2.5 ΔL (value hints fire more often)
 *   - L-axis priority weighted ×1.5 in the move sort (value wins ties)
 *   - Chroma hints hidden in the Beginner tier
 *   - "Deepen", "overshot", "enrich" never appear
 */

import { hexToLab } from '@afa/color-engine';

export type FeedbackTier = 'zen' | 'praise' | 'polish' | 'direct' | 'instructive';
export type FeedbackAxis = 'value' | 'hue' | 'tone';
export type SkillTier = 'beginner' | 'intermediate' | 'advanced';

export interface Feedback {
  readonly tier: FeedbackTier;
  readonly text: string;
  readonly axis: FeedbackAxis | null;
  /**
   * Set only when tier === 'zen'. The index into ZEN_STRINGS of the
   * line returned. Used by the reducer to suppress immediate repeats.
   */
  readonly zenIndex: number | null;
}

/**
 * Twelve zen-band strings for score ≥ 94. Drawn with a no-consecutive-
 * repeat rule (the caller passes `lastZenIndex`; we avoid that value).
 */
export const ZEN_STRINGS: ReadonlyArray<string> = [
  'Right on.',
  'Perfect.',
  'Nailed.',
  'Yes.',
  'A whisper from here.',
  "Painter's eye.",
  'Dead on.',
  'Like you knew.',
  'Quiet match.',
  'Inevitable.',
  'Sealed.',
  'The eye agrees.',
];

const PRAISE_BEGINNER: ReadonlyArray<string> = ['So close.', 'Beautiful.', 'Almost.'];
const PRAISE_INTERMEDIATE_EXTRA: ReadonlyArray<string> = ["Painter's eye.", 'Quiet match.'];

// L-axis triggers tighter than hue: per Carder, value tolerance is the
// tightest perceptual axis. Hue triggers stay at 4 ΔLab on a/b.
const L_AXIS_THRESHOLD = 2.5;
const HUE_AXIS_THRESHOLD = 4;
const CHROMA_HIGH_THRESHOLD = 8; // mix more saturated than target
const CHROMA_LOW_THRESHOLD = -8; // mix more muted than target

// Value moves win ties against equal-magnitude hue moves.
const L_AXIS_PRIORITY_WEIGHT = 1.5;

// Skill-tier thresholds in mixesCompleted.
const INTERMEDIATE_AT = 16;
const ADVANCED_AT = 51;

function skillTierFor(mixesCompleted: number): SkillTier {
  if (mixesCompleted >= ADVANCED_AT) return 'advanced';
  if (mixesCompleted >= INTERMEDIATE_AT) return 'intermediate';
  return 'beginner';
}

type Axis =
  | { kind: 'value-lighter'; mag: number } // mix too dark → tell player to lighten
  | { kind: 'value-darker'; mag: number } // mix too light → tell player to darken
  | { kind: 'hue-warmer'; mag: number } // mix needs more yellow
  | { kind: 'hue-cooler'; mag: number } // mix needs more blue
  | { kind: 'hue-redder'; mag: number }
  | { kind: 'hue-greener'; mag: number }
  | { kind: 'tone-muted'; mag: number } // mix over-saturated → mute it
  | { kind: 'tone-saturated'; mag: number }; // mix too gray → saturate

function findMoves(targetHex: string, mixedHex: string, tier: SkillTier): Axis[] {
  const t = hexToLab(targetHex);
  const m = hexToLab(mixedHex);
  const dL = t.L - m.L; // >0 → target is lighter
  const da = t.a - m.a; // >0 → target has more red
  const db = t.b - m.b; // >0 → target has more yellow (warmer)
  const Ct = Math.hypot(t.a, t.b);
  const Cm = Math.hypot(m.a, m.b);
  const dC = Ct - Cm; // >0 → target is more saturated

  // Over-tinted detection: when the mix is BOTH lighter AND less saturated
  // than the target by significant margins, the player has used too much
  // white. Suggesting "darken with burnt umber" here is wrong — it would
  // muddy the mix, not match it. The correct advice is "pull back the
  // white" (equivalently: more chromatic pigment). Test case the user
  // flagged: cool rose target (4× white + 1× magenta) vs over-tinted mix
  // (9× white + 1× magenta) — value-darker math says "add umber/blue"
  // but the actual fix is more magenta or less white.
  const isOverTinted = dL < 0 && dC > CHROMA_HIGH_THRESHOLD;

  const moves: Axis[] = [];
  if (Math.abs(dL) > L_AXIS_THRESHOLD && !isOverTinted) {
    moves.push(
      dL > 0
        ? { kind: 'value-lighter', mag: Math.abs(dL) * L_AXIS_PRIORITY_WEIGHT }
        : { kind: 'value-darker', mag: Math.abs(dL) * L_AXIS_PRIORITY_WEIGHT },
    );
  }
  if (Math.abs(db) > HUE_AXIS_THRESHOLD) {
    moves.push(
      db > 0
        ? { kind: 'hue-warmer', mag: Math.abs(db) }
        : { kind: 'hue-cooler', mag: Math.abs(db) },
    );
  }
  if (Math.abs(da) > HUE_AXIS_THRESHOLD) {
    moves.push(
      da > 0
        ? { kind: 'hue-redder', mag: Math.abs(da) }
        : { kind: 'hue-greener', mag: Math.abs(da) },
    );
  }
  // tone-saturated ("pull back the white") is available to all tiers
  // because over-tinting is the single most common beginner mistake and
  // they can act on this without needing the complementary-color concept.
  // When the over-tinted case is detected, boost the magnitude with the
  // value-axis contribution so this move dominates the sort.
  if (dC > CHROMA_HIGH_THRESHOLD) {
    const mag = isOverTinted ? Math.abs(dL) * L_AXIS_PRIORITY_WEIGHT + Math.abs(dC) : Math.abs(dC);
    moves.push({ kind: 'tone-saturated', mag });
  }
  // tone-muted (over-saturated mix → add complement) stays gated to
  // intermediate+ because acting on it requires complementary-color logic.
  if (tier !== 'beginner' && dC < CHROMA_LOW_THRESHOLD) {
    moves.push({ kind: 'tone-muted', mag: Math.abs(dC) });
  }
  moves.sort((a, b) => b.mag - a.mag);
  return moves;
}

function axisOf(kind: Axis['kind']): FeedbackAxis {
  if (kind.startsWith('value')) return 'value';
  if (kind.startsWith('hue')) return 'hue';
  return 'tone';
}

// ─── Copy banks ────────────────────────────────────────────────────────────

// Each axis × tier × score-band has a controlled string. The
// progression sharpens: Beginner is one-clause action; Intermediate
// names a pigment family; Advanced explains the WHY (so the player
// learns why one pigment darkens differently than another).

const POLISH_COPY: Record<Axis['kind'], Record<SkillTier, string>> = {
  'value-lighter': {
    beginner: 'Just a touch lighter.',
    intermediate: 'A breath lighter — try a hint of yellow or white.',
    advanced: 'A breath of Titanium White (or a whisper of yellow on warm hues).',
  },
  'value-darker': {
    beginner: 'Just a touch darker.',
    intermediate: 'A breath darker — burnt umber or blue.',
    advanced: 'A whisper of Burnt Umber to darken without cooling.',
  },
  'hue-warmer': {
    beginner: 'A touch warmer.',
    intermediate: 'Slightly more yellow.',
    advanced: 'A breath of Yellow Medium — leans warm and clean.',
  },
  'hue-cooler': {
    beginner: 'A touch cooler.',
    intermediate: 'Slightly more blue.',
    advanced: 'A breath of Phthalo Blue (Green Shade) to cool without going purple.',
  },
  'hue-redder': {
    beginner: 'A touch more red.',
    intermediate: 'Slightly more red.',
    advanced: 'A breath of Naphthol Red — warm and clean.',
  },
  'hue-greener': {
    beginner: 'A touch more green.',
    intermediate: 'Slightly more green.',
    advanced: 'A whisper of Phthalo Green to pull cool.',
  },
  'tone-muted': {
    // Hidden at beginner — but provide a fallback for safety
    beginner: 'Gentler.',
    intermediate: 'A touch more muted — gentle.',
    advanced: 'A whisper of the complement (green for red, orange for blue) will mute it.',
  },
  'tone-saturated': {
    beginner: 'Pull back the white.',
    intermediate: 'More saturated — pull the white out.',
    advanced: 'Pull the white out — milky reads as too blue.',
  },
};

const DIRECT_COPY: Record<Axis['kind'], Record<SkillTier, string>> = {
  'value-lighter': {
    beginner: 'Lighten it.',
    intermediate: 'Lighter — yellow or white.',
    advanced: 'Yellow lightens warm colors; white lightens cool ones.',
  },
  'value-darker': {
    beginner: 'Darken it.',
    intermediate: 'Darker — a little burnt umber or blue.',
    advanced: 'Burnt Umber darkens without cooling; blue darkens and cools.',
  },
  'hue-warmer': {
    beginner: 'Warmer.',
    intermediate: 'More yellow.',
    advanced: 'Yellow Medium leans warm — push the mix toward yellow.',
  },
  'hue-cooler': {
    beginner: 'Cooler.',
    intermediate: 'More blue.',
    advanced: 'Phthalo Blue (Green Shade) cools without going purple.',
  },
  'hue-redder': {
    beginner: 'More red.',
    intermediate: 'More red.',
    advanced: 'Naphthol Red — warm and clean.',
  },
  'hue-greener': {
    beginner: 'More green.',
    intermediate: 'More green.',
    advanced: 'Phthalo Green pulls toward green and cools.',
  },
  'tone-muted': {
    beginner: 'Muted — gentle.',
    intermediate: 'Muted — a touch of the complement.',
    advanced: 'Over-saturated. The opposite hue will mute it.',
  },
  'tone-saturated': {
    beginner: 'Less white.',
    intermediate: 'More saturated — less white.',
    advanced: 'Pull the white out — milky means too blue.',
  },
};

const INSTRUCTIVE_COPY: Record<Axis['kind'], Record<SkillTier, string>> = {
  'value-lighter': {
    beginner: 'Value first — yours is too dark. Lighten it.',
    intermediate: 'Value first. Yours is too dark — yellow or white.',
    advanced: 'Value first. Yellow lightens warm hues, white lightens cool ones.',
  },
  'value-darker': {
    beginner: 'Value first — yours is too light. Darken it.',
    intermediate: 'Value first. Yours is too light — burnt umber or blue.',
    advanced: 'Value first. Burnt Umber darkens warms without cooling them.',
  },
  'hue-warmer': {
    beginner: 'Yours is too cool. Warmer.',
    intermediate: 'Yours is more blue than the target. The opposite is yellow.',
    advanced: 'Yours is more blue. The opposite of blue is yellow — push that way.',
  },
  'hue-cooler': {
    beginner: 'Yours is too warm. Cooler.',
    intermediate: 'Yours is more orange than the target. The opposite is blue.',
    advanced: 'Yours is more orange. The opposite of orange is blue — push that way.',
  },
  'hue-redder': {
    beginner: 'Yours is too green. More red.',
    intermediate: 'Yours is more green. The opposite is red.',
    advanced: 'Yours is more green. Red is the opposite — Naphthol Red.',
  },
  'hue-greener': {
    beginner: 'Yours is too red. More green.',
    intermediate: 'Yours is more red. The opposite is green.',
    advanced: 'Yours is more red. The opposite of red is green — Phthalo Green.',
  },
  'tone-muted': {
    beginner: 'Yours is too saturated. Gentler.',
    intermediate: 'Over-saturated. A touch of the complement will mute it.',
    advanced: 'Over-saturated. A touch of green mutes red, orange mutes blue — the complement.',
  },
  'tone-saturated': {
    beginner: 'Yours is milky. Pull back the white.',
    intermediate: 'Going milky means too blue. Pull the white out.',
    advanced: 'Milky reads as too blue. Pull the white out — let the hue carry it.',
  },
};

// ─── Main entry point ──────────────────────────────────────────────────────

export interface FeedbackOptions {
  readonly mixesCompleted: number;
  readonly lastZenIndex: number | null;
}

export function feedbackFor(
  score: number,
  targetHex: string,
  mixedHex: string,
  opts: FeedbackOptions,
): Feedback {
  const tier = skillTierFor(opts.mixesCompleted);

  // Score bands tuned 2026-05-20: 85–89 used to land in praise ("Beautiful.")
  // but the player at 88 can still see real gaps in their mix — that range
  // deserves an actionable polish hint. Praise now starts at 90, and zen
  // ("Right on.", "Perfect.") starts at 95 instead of 94 so the top band
  // genuinely reads as near-perfection.
  if (score >= 95) {
    return zen(opts.lastZenIndex);
  }
  if (score >= 90) {
    return praise(tier);
  }

  const moves = findMoves(targetHex, mixedHex, tier);
  if (moves.length === 0) {
    // We have moves below the score threshold but no axis exceeded the
    // delta gate — fall back to praise rather than emit empty text.
    return praise(tier);
  }

  const primary = moves[0];
  const axis = axisOf(primary.kind);

  if (score >= 70) {
    return {
      tier: 'polish',
      text: POLISH_COPY[primary.kind][tier],
      axis,
      zenIndex: null,
    };
  }
  if (score >= 50) {
    return {
      tier: 'direct',
      text: DIRECT_COPY[primary.kind][tier],
      axis,
      zenIndex: null,
    };
  }
  return {
    tier: 'instructive',
    text: INSTRUCTIVE_COPY[primary.kind][tier],
    axis,
    zenIndex: null,
  };
}

function zen(lastZenIndex: number | null): Feedback {
  // Pick uniformly at random, but skip `lastZenIndex` so we never repeat
  // consecutively. With 12 strings this almost never matters; with 2 it
  // alternates strictly.
  const n = ZEN_STRINGS.length;
  let idx = Math.floor(Math.random() * n);
  if (lastZenIndex != null && n > 1 && idx === lastZenIndex) {
    idx = (idx + 1) % n;
  }
  return { tier: 'zen', text: ZEN_STRINGS[idx]!, axis: null, zenIndex: idx };
}

function praise(tier: SkillTier): Feedback {
  const bank: ReadonlyArray<string> =
    tier === 'beginner' ? PRAISE_BEGINNER : [...PRAISE_BEGINNER, ...PRAISE_INTERMEDIATE_EXTRA];
  const text = bank[Math.floor(Math.random() * bank.length)] ?? PRAISE_BEGINNER[0]!;
  return { tier: 'praise', text, axis: null, zenIndex: null };
}
