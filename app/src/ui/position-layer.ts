import type { CustomLayerInterface } from 'maplibre-gl';
import { metresPerPt, offsetOf } from '../core/map';
import type { MyLocation } from '../state/my-location';
import { mapView } from '../state/view';
import { programOf, vectorOf } from './program';

/** LOOK-1 */
const COLOURS = { fresh: '#D42A20', old: '#8A949E', edge: '#FFFFFF' };
/** The dot with its white edge, and the edge of the circle (DESIGN.md, Position dot), in pt. */
const DOT_PT = 7;
const REACH_PT = DOT_PT + 2;
const LINE_PT = 1.5;

const UNIFORMS = ['size', 'middle', 'radius', 'isFresh'] as const;

/** What it draws with, in the graphics context of the map. */
interface Tools {
  readonly program: WebGLProgram;
  readonly at: Readonly<Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>>;
}

/** All of the map, because the circle can be larger. */
const VERTEX = `#version 300 es
uniform vec2 size;
out vec2 place;
void main() {
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  place = corner * size;
  gl_Position = vec4(2.0 * corner.x - 1.0, 1.0 - 2.0 * corner.y, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 middle;
uniform float radius;
uniform bool isFresh;
in vec2 place;
out vec4 colour;
float far;
float pixel;
float within(float limit) { return clamp((limit - far) / pixel + 0.5, 0.0, 1.0); }
void main() {
  pixel = fwidth(place.x);
  far = distance(place, middle);
  vec3 tint = isFresh ? ${vectorOf(COLOURS.fresh)} : ${vectorOf(COLOURS.old)};
  if (radius > ${REACH_PT.toFixed(1)}) {
    float inner = within(radius - ${LINE_PT.toFixed(1)});
    float opacity = 0.08 * inner + 0.6 * (within(radius) - inner);
    colour = vec4(tint * opacity, opacity);
  }
  float dot = within(${REACH_PT.toFixed(1)});
  vec3 of = mix(${vectorOf(COLOURS.edge)}, tint, within(${DOT_PT.toFixed(1)}));
  colour = vec4(of * dot, dot) + colour * (1.0 - dot);
}`;

/** Draws the user's position with the circle of its accuracy, over sun and shade and in the same frame as the map (POS-4, OVL-5). */
export class PositionLayer implements CustomLayerInterface {
  readonly id = 'position';
  readonly type = 'custom';
  private tools: Tools | null = null;
  private readonly dot: Pick<MyLocation['dot'], 'peek'>;

  constructor(dot: Pick<MyLocation['dot'], 'peek'>) {
    this.dot = dot;
  }

  onAdd(_map: unknown, gl: WebGL2RenderingContext): void {
    const program = programOf(gl, VERTEX, FRAGMENT);
    const at = Object.fromEntries(UNIFORMS.map((name) => [name, gl.getUniformLocation(program, name)])) as Tools['at'];
    this.tools = { program, at };
  }

  render(gl: WebGL2RenderingContext): void {
    const dot = this.dot.peek();
    const view = mapView.peek();
    if (!dot || !view || !this.tools) return;
    const { program, at } = this.tools;
    const { x, y } = offsetOf(dot, view);
    gl.useProgram(program);
    gl.uniform2f(at.size, view.width, view.height);
    gl.uniform2f(at.middle, view.crosshair.x + x, view.crosshair.y + y);
    gl.uniform1f(at.radius, dot.radiusM / metresPerPt(dot.lat, view.zoom));
    gl.uniform1i(at.isFresh, dot.isFresh ? 1 : 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}
