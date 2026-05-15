/*
 * @afa/fluid-engine — public surface
 *
 * Consumers should only import from this module. Everything else under
 * src/ is implementation detail and may change without notice.
 */

export { FluidCanvas } from './FluidCanvas';
export type { FluidCanvasProps } from './FluidCanvas';
export { PAINT_CONFIG } from './config';
export type { FluidConfig } from './config';
export type { DiagnosticReport, FluidEngineHandle, SplatInput, SplatPigmentInput } from './types';
