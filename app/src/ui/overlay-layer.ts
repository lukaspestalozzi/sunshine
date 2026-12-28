import type { CustomLayerInterface } from 'maplibre-gl';
import { placeOf, rowBytes, SHADE, SUN } from '../core/cells';
import type { Overlay, Shown } from '../state/overlay';
import { settings } from '../state/settings';
import { mapView } from '../state/view';

/** LOOK-1 */
const COLOURS = { shade: '#3A6496', fog: '#E1E6EB', hatch: '#66717D' };
/** The stripes of the hatching (DESIGN.md, Colors), in pt at the zoom of the overlay, across them. */
const STRIPE_PT = 2.5;
const PERIOD_PT = 8;

const UNIFORMS = ['topLeft', 'bottomRight', 'size', 'cellPt', 'firstStripe', 'opacity'] as const;

/** What it draws with, in the graphics context of the map. */
interface Tools {
  readonly program: WebGLProgram;
  readonly at: Readonly<Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>>;
  readonly texture: WebGLTexture;
}

const VERTEX = `#version 300 es
uniform vec2 topLeft;
uniform vec2 bottomRight;
uniform vec2 size;
out vec2 cell;
void main() {
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  cell = corner * size;
  gl_Position = vec4(mix(topLeft, bottomRight, corner), 0.0, 1.0);
}`;

/** A colour as the shader takes it. */
function vectorOf(colour: string): string {
  return `vec3(${[1, 3, 5].map((at) => (Number.parseInt(colour.slice(at, at + 2), 16) / 255).toFixed(4)).join(', ')})`;
}

/** Each pixel looks up its cell, so that the edges are crisp at every zoom (OVL-5). */
const FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
precision highp usampler2D;
uniform usampler2D states;
uniform vec2 size;
uniform float cellPt;
uniform float firstStripe;
uniform float opacity;
${Object.entries(COLOURS).map(([name, colour]) => `const vec3 ${name} = ${vectorOf(colour)};`).join('\n')}
in vec2 cell;
out vec4 colour;
void main() {
  float across = (cell.x + cell.y) * cellPt / sqrt(2.0) + firstStripe;
  // Only here, where all pixels go the same way, is the difference to the next one defined.
  float pixel = fwidth(across);
  ivec2 at = clamp(ivec2(floor(cell)), ivec2(0), ivec2(size) - 1);
  uint state = (texelFetch(states, ivec2(at.x >> 2, at.y), 0).r >> uint(2 * (at.x & 3))) & 3u;
  if (state == ${SUN}u) discard;
  vec3 tint = shade;
  if (state != ${SHADE}u) {
    float middle = abs(mod(across, ${PERIOD_PT.toFixed(1)}) - ${(PERIOD_PT / 2).toFixed(1)});
    tint = mix(hatch, fog, clamp((middle - ${(STRIPE_PT / 2).toFixed(2)}) / pixel + 0.5, 0.0, 1.0));
  }
  colour = vec4(tint * opacity, opacity);
}`;

/** Draws the overlay between the tiles and what stands above them, in the same frame as the map (AD-12). */
export class OverlayLayer implements CustomLayerInterface {
  readonly id = 'overlay';
  readonly type = 'custom';
  /** The states that the texture holds. */
  private drawn: Shown | null = null;
  private tools: Tools | null = null;
  private readonly shown: Pick<Overlay['shown'], 'peek'>;

  constructor(shown: Pick<Overlay['shown'], 'peek'>) {
    this.shown = shown;
  }

  onAdd(_map: unknown, gl: WebGL2RenderingContext): void {
    const program = programOf(gl);
    const at = Object.fromEntries(UNIFORMS.map((name) => [name, gl.getUniformLocation(program, name)])) as Tools['at'];
    this.tools = { program, at, texture: gl.createTexture() };
    this.drawn = null;
  }

  render(gl: WebGL2RenderingContext): void {
    const shown = this.shown.peek();
    const view = mapView.peek();
    if (!shown || !view || !this.tools) return;
    const { program, at, texture } = this.tools;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    if (shown !== this.drawn) load(gl, shown);
    this.drawn = shown;
    gl.useProgram(program);
    const { width, height } = view;
    if (shown === 'night') {
      gl.uniform2f(at.topLeft, -1, 1);
      gl.uniform2f(at.bottomRight, 1, -1);
      gl.uniform2f(at.size, 1, 1);
    } else {
      const { area } = shown;
      const { x, y, cellPt } = placeOf(area, view);
      const right = x + area.columns * cellPt;
      const bottom = y + area.rows * cellPt;
      gl.uniform2f(at.topLeft, (2 * x) / width - 1, 1 - (2 * y) / height);
      gl.uniform2f(at.bottomRight, (2 * right) / width - 1, 1 - (2 * bottom) / height);
      gl.uniform2f(at.size, area.columns, area.rows);
      gl.uniform1f(at.cellPt, area.cellPt);
      // The stripes count from the corner of the map, so that they go on from one area to the next.
      gl.uniform1f(at.firstStripe, (((area.west + area.north) * area.cellPt) / Math.SQRT2) % PERIOD_PT);
    }
    gl.uniform1f(at.opacity, settings.overlayOpacity.peek() / 100);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}

/** Puts the packed states into the bound texture, one byte with four cells a texel. */
function load(gl: WebGL2RenderingContext, shown: Shown): void {
  const states = shown === 'night' ? new Uint8Array([SHADE]) : shown.states;
  const [width, height] = shown === 'night' ? [1, 1] : [rowBytes(shown.area.columns), shown.area.rows];
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8UI, width, height, 0, gl.RED_INTEGER, gl.UNSIGNED_BYTE, states);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
}

function programOf(gl: WebGL2RenderingContext): WebGLProgram {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type) as WebGLShader;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
    throw new Error(`The overlay can't be drawn: ${gl.getProgramInfoLog(program)}`);
  }
  return program;
}
