/*
 * @afa/fluid-engine — public surface
 *
 * Consumers should only import from this module. Everything else under
 * src/ is implementation detail and may change without notice.
 */

export { FluidCanvas } from './FluidCanvas';
export type { FluidCanvasProps } from './FluidCanvas';
export { ADD_PRESET, configForPhase, MIX_PRESET, PAINT_CONFIG, PLAY_PRESET } from './config';
export type { FluidConfig, Phase } from './config';
export { DebugConfigPanel } from './debug/DebugConfigPanel';
export type { DebugConfigPanelProps } from './debug/DebugConfigPanel';
export type { DiagnosticReport, FluidEngineHandle, SplatInput, SplatPigmentInput } from './types';
