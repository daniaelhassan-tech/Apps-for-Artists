/** sRGB color, channels in [0, 255], gamma-encoded. */
export interface RGB {
  r: number;
  g: number;
  b: number;
}

/** Linear-light RGB, channels in [0, 1], gamma decoded. Where mixing math happens. */
export interface LinearRGB {
  r: number;
  g: number;
  b: number;
}

/** CIE XYZ tristimulus values (D65 reference white). */
export interface XYZ {
  x: number;
  y: number;
  z: number;
}

/** CIE L*a*b* (D65). The perceptual color space we score in. */
export interface Lab {
  L: number;
  a: number;
  b: number;
}

/** A single paint contribution to a mix. */
export interface MixInput {
  /** Color Index id of the pigment (e.g., "PB15"). Must exist in @afa/paint-data. */
  readonly pigmentId: string;
  /** Quantity in grams (or any consistent unit). Must be >= 0. */
  readonly grams: number;
}
