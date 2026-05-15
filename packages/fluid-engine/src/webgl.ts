/*
 * WebGL helpers: context probe, shader compile, program link, FBO/double-FBO,
 * full-screen quad blitter.
 *
 * Adapted from Pavel Dobryakov's WebGL-Fluid-Simulation (MIT, 2017) for use
 * with expo-gl's `<GLView onContextCreate>` handle. The shape of the runtime
 * GL object exposed by expo-gl is WebGL2-compatible; we treat it as a normal
 * WebGL2RenderingContext (or fall back to WebGL1 capability paths if WebGL2
 * extensions don't probe through).
 */

import type { ExpoWebGLRenderingContext } from 'expo-gl';

// expo-gl's context is a runtime instance that matches the WebGL spec. We
// type it as ExpoWebGLRenderingContext to satisfy the SDK's frame-flush method
// (gl.endFrameEXP) but otherwise treat it like any WebGL2 context.
export type GL = ExpoWebGLRenderingContext;

export type SupportedFormat = {
  internalFormat: number;
  format: number;
} | null;

export type WebGLCaps = {
  isWebGL2: boolean;
  halfFloatTexType: number;
  formatRGBA: SupportedFormat;
  formatRG: SupportedFormat;
  formatR: SupportedFormat;
  supportLinearFiltering: boolean;
};

export type FBO = {
  texture: WebGLTexture;
  fbo: WebGLFramebuffer;
  width: number;
  height: number;
  texelSizeX: number;
  texelSizeY: number;
  attach: (id: number) => number;
};

export type DoubleFBO = {
  width: number;
  height: number;
  texelSizeX: number;
  texelSizeY: number;
  read: FBO;
  write: FBO;
  swap: () => void;
};

// WebGL2 constants that aren't in the WebGL1 TS types. expo-gl exposes them
// at runtime on WebGL2 contexts; we read them off the live `gl` object.
// RGBA / RGB are WebGL1+ and available on the typed GL interface directly,
// so they're NOT listed here.
type GL2Constants = {
  HALF_FLOAT: number;
  RGBA16F: number;
  RG16F: number;
  R16F: number;
  RG: number;
  RED: number;
};

const g2 = (gl: GL): GL2Constants => gl as unknown as GL2Constants;

export function probeWebGLCaps(gl: GL): WebGLCaps {
  // expo-gl on SDK 54 reports a WebGL2 context. We verify by sniffing for
  // a WebGL2-only constant; if it's missing, treat as WebGL1.
  const isWebGL2 = typeof (gl as unknown as { HALF_FLOAT?: number }).HALF_FLOAT === 'number';

  let halfFloatTexType: number;
  let supportLinearFiltering = false;

  if (isWebGL2) {
    // WebGL2 path: half-float is core, but rendering to it needs
    // EXT_color_buffer_float. Linear filtering of float textures needs
    // OES_texture_float_linear.
    gl.getExtension('EXT_color_buffer_float');
    supportLinearFiltering = gl.getExtension('OES_texture_float_linear') != null;
    halfFloatTexType = g2(gl).HALF_FLOAT;
  } else {
    const halfFloat = gl.getExtension('OES_texture_half_float');
    supportLinearFiltering = gl.getExtension('OES_texture_half_float_linear') != null;
    if (halfFloat == null) {
      // No half-float at all. Surface this so the UI can show a friendly error.
      return {
        isWebGL2: false,
        halfFloatTexType: 0,
        formatRGBA: null,
        formatRG: null,
        formatR: null,
        supportLinearFiltering: false,
      };
    }
    halfFloatTexType = (halfFloat as { HALF_FLOAT_OES: number }).HALF_FLOAT_OES;
  }

  let formatRGBA: SupportedFormat;
  let formatRG: SupportedFormat;
  let formatR: SupportedFormat;

  if (isWebGL2) {
    formatRGBA = getSupportedFormat(gl, g2(gl).RGBA16F, gl.RGBA, halfFloatTexType);
    formatRG = getSupportedFormat(gl, g2(gl).RG16F, g2(gl).RG, halfFloatTexType);
    formatR = getSupportedFormat(gl, g2(gl).R16F, g2(gl).RED, halfFloatTexType);
  } else {
    formatRGBA = getSupportedFormat(gl, gl.RGBA, gl.RGBA, halfFloatTexType);
    formatRG = getSupportedFormat(gl, gl.RGBA, gl.RGBA, halfFloatTexType);
    formatR = getSupportedFormat(gl, gl.RGBA, gl.RGBA, halfFloatTexType);
  }

  return { isWebGL2, halfFloatTexType, formatRGBA, formatRG, formatR, supportLinearFiltering };
}

function getSupportedFormat(
  gl: GL,
  internalFormat: number,
  format: number,
  type: number,
): SupportedFormat {
  if (!supportRenderTextureFormat(gl, internalFormat, format, type)) {
    // Fall through to wider formats. WebGL1 path lands on RGBA above.
    const { RGBA16F, RG16F, RG, R16F } = g2(gl);
    switch (internalFormat) {
      case R16F:
        return getSupportedFormat(gl, RG16F, RG, type);
      case RG16F:
        return getSupportedFormat(gl, RGBA16F, gl.RGBA, type);
      default:
        return null;
    }
  }
  return { internalFormat, format };
}

function supportRenderTextureFormat(
  gl: GL,
  internalFormat: number,
  format: number,
  type: number,
): boolean {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, 4, 4, 0, format, type, null);
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  // Best-effort cleanup; ignore failures.
  gl.bindTexture(gl.TEXTURE_2D, null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return status === gl.FRAMEBUFFER_COMPLETE;
}

export function compileShader(
  gl: GL,
  type: number,
  source: string,
  keywords: readonly string[] | null = null,
): WebGLShader {
  const sourceWithKeywords = addKeywords(source, keywords);
  const shader = gl.createShader(type);
  if (shader == null) throw new Error('gl.createShader returned null');
  gl.shaderSource(shader, sourceWithKeywords);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader);
    throw new Error(`Shader compile failed: ${info ?? '(no log)'}`);
  }
  return shader;
}

function addKeywords(source: string, keywords: readonly string[] | null): string {
  if (keywords == null) return source;
  return keywords.map((k) => `#define ${k}\n`).join('') + source;
}

export type ProgramHandle = {
  program: WebGLProgram;
  uniforms: Record<string, WebGLUniformLocation>;
  bind: () => void;
};

export function createProgram(
  gl: GL,
  vertexShader: WebGLShader,
  fragmentShader: WebGLShader,
  attributeLocations: Readonly<Record<string, number>> | null = null,
): ProgramHandle {
  const program = gl.createProgram();
  if (program == null) throw new Error('gl.createProgram returned null');
  gl.attachShader(program, vertexShader);
  gl.attachShader(program, fragmentShader);
  // Pin attribute locations BEFORE linking. The particle deposit program uses
  // this so `aSlot` lives at location 1 — away from the blitter's `aPosition`
  // at location 0, so we don't have to rebind the quad VBO around deposit.
  if (attributeLocations != null) {
    for (const [name, loc] of Object.entries(attributeLocations)) {
      gl.bindAttribLocation(program, loc, name);
    }
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(program);
    throw new Error(`Program link failed: ${info ?? '(no log)'}`);
  }
  const uniforms = getUniforms(gl, program);
  return {
    program,
    uniforms,
    bind: () => gl.useProgram(program),
  };
}

function getUniforms(gl: GL, program: WebGLProgram): Record<string, WebGLUniformLocation> {
  const uniforms: Record<string, WebGLUniformLocation> = {};
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number;
  for (let i = 0; i < count; i++) {
    const info = gl.getActiveUniform(program, i);
    if (info == null) continue;
    const loc = gl.getUniformLocation(program, info.name);
    if (loc == null) continue;
    uniforms[info.name] = loc;
  }
  return uniforms;
}

export function createFBO(
  gl: GL,
  w: number,
  h: number,
  internalFormat: number,
  format: number,
  type: number,
  filter: number,
): FBO {
  gl.activeTexture(gl.TEXTURE0);
  const texture = gl.createTexture();
  if (texture == null) throw new Error('createTexture returned null');
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, w, h, 0, format, type, null);

  const fbo = gl.createFramebuffer();
  if (fbo == null) throw new Error('createFramebuffer returned null');
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  gl.viewport(0, 0, w, h);
  gl.clear(gl.COLOR_BUFFER_BIT);

  const texelSizeX = 1.0 / w;
  const texelSizeY = 1.0 / h;

  return {
    texture,
    fbo,
    width: w,
    height: h,
    texelSizeX,
    texelSizeY,
    attach(id: number) {
      gl.activeTexture(gl.TEXTURE0 + id);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      return id;
    },
  };
}

export function createDoubleFBO(
  gl: GL,
  w: number,
  h: number,
  internalFormat: number,
  format: number,
  type: number,
  filter: number,
): DoubleFBO {
  let fbo1 = createFBO(gl, w, h, internalFormat, format, type, filter);
  let fbo2 = createFBO(gl, w, h, internalFormat, format, type, filter);

  return {
    width: w,
    height: h,
    texelSizeX: fbo1.texelSizeX,
    texelSizeY: fbo1.texelSizeY,
    get read() {
      return fbo1;
    },
    get write() {
      return fbo2;
    },
    swap() {
      const tmp = fbo1;
      fbo1 = fbo2;
      fbo2 = tmp;
    },
  };
}

// Full-screen quad blitter. Call createBlitter once after the GL context is up;
// the returned function draws to an FBO (or the default framebuffer when target=null).
export function createBlitter(gl: GL): (target: FBO | null, clear?: boolean) => void {
  const vbo = gl.createBuffer();
  const ibo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, -1, 1, 1, 1, 1, -1]), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0, 1, 2, 0, 2, 3]), gl.STATIC_DRAW);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.enableVertexAttribArray(0);

  return (target: FBO | null, clear = false) => {
    if (target == null) {
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    } else {
      gl.viewport(0, 0, target.width, target.height);
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo);
    }
    if (clear) {
      gl.clearColor(0.0, 0.0, 0.0, 1.0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
  };
}

// Compute (width, height) for a target square-ish resolution based on the
// drawing buffer's aspect. Mirrors Dobryakov's getResolution.
export function getResolution(gl: GL, resolution: number): { width: number; height: number } {
  let aspectRatio = gl.drawingBufferWidth / gl.drawingBufferHeight;
  if (aspectRatio < 1) aspectRatio = 1.0 / aspectRatio;
  const min = Math.round(resolution);
  const max = Math.round(resolution * aspectRatio);
  if (gl.drawingBufferWidth > gl.drawingBufferHeight) return { width: max, height: min };
  return { width: min, height: max };
}
