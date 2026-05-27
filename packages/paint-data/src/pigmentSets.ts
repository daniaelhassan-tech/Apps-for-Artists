/*
 * Curated pigment sets — the four canonical "swap your set" presets plus
 * a Studio Mix slot for the player's own selection.
 *
 * Each set is a small array of pigment ids that becomes the active dock
 * via game-shell's activePalette slot. `requiresPass` is honored by the
 * UI — pass-locked sets kick to Studio Pass when the player doesn't have
 * the entitlement.
 */

export interface PigmentSet {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  /**
   * Pigment ids. `null` means "the player picks" — only valid for the
   * studio-custom slot, which reads from journeyState.customSetPigments.
   */
  readonly pigments: readonly string[] | null;
  readonly requiresPass: boolean;
}

/** Carder oil-painter's palette. Four pigments. Free. */
export const CARDER_SET_IDS: readonly string[] = [
  'PB15:0', // Ultramarine (using PB15:0 as a stand-in)
  'PY175', // Cad Yellow
  'PR112', // Cad Red Light
  'PW6', // Titanium White
];

export const PIGMENT_SETS: readonly PigmentSet[] = [
  {
    id: 'carder',
    name: 'Carder',
    description: "The oil-painter's four.",
    pigments: CARDER_SET_IDS,
    requiresPass: false,
  },
  {
    id: 'golden',
    name: 'Golden',
    description: 'Modern professional acrylics.',
    pigments: ['PB15:3', 'PY175', 'PR122', 'PW6', 'PBk7'],
    requiresPass: true,
  },
  {
    id: 'daniel-smith',
    name: 'Daniel Smith',
    description: 'Watercolorist favorites.',
    pigments: ['PB15:0', 'PY154', 'PR112', 'PBr7', 'PW6'],
    requiresPass: true,
  },
  {
    id: 'old-masters',
    name: 'Old Masters',
    description: 'Earth pigments + lead white.',
    pigments: ['PBr7', 'PY154', 'PR112', 'PW6', 'PBk7'],
    requiresPass: true,
  },
  {
    id: 'studio-custom',
    name: 'Studio Mix',
    description: 'Pick your own.',
    pigments: null,
    requiresPass: false,
  },
];

export function getPigmentSet(id: string): PigmentSet | undefined {
  return PIGMENT_SETS.find((s) => s.id === id);
}
