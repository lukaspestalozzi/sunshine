/**
 * The accessibility tree as screen readers get it (STEPS.md 6.15), read from Chromium through its
 * debugger (CDP `Accessibility`): roles, names, values, states and the reading order. Firefox and
 * WebKit offer Playwright no such tree, so these steps are not available there (step 216).
 */
import { unavailable } from './define';
import type { Target } from './params';
import type { ScenarioWorld } from './world';

export interface AxNode {
  nodeId: string;
  ignored: boolean;
  role?: { value?: unknown };
  name?: { value?: unknown };
  value?: { value?: unknown };
  properties?: { name: string; value: { value?: unknown } }[];
  childIds?: string[];
  parentId?: string;
  backendDOMNodeId?: number;
}

function cdp(w: ScenarioWorld) {
  if (!w.cdp) unavailable('the accessibility checks read the accessibility tree through the Chromium debugger');
  return w.cdp;
}

/** The remote object of a target's element (or the element it wraps that the user operates). */
export async function objectIdOf(w: ScenarioWorld, t: Target, operated: boolean): Promise<string> {
  const value = t.kind === 'id' ? t.id : t.text;
  const expr = `(() => { const h = window.__sunshineBddHelpers; const e = h.find(${JSON.stringify(t.kind)}, ${JSON.stringify(value)}, null); return ${operated ? 'h.operated(e)' : 'e'}; })()`;
  const r = await cdp(w).send('Runtime.evaluate', { expression: expr, returnByValue: false });
  if (r.exceptionDetails || !r.result.objectId)
    throw new Error(`${t.raw}: ${r.exceptionDetails?.exception?.description ?? 'no element'}`);
  return r.result.objectId;
}

/** The accessibility node of a target's operated element (6.15). */
export async function axNodeOf(w: ScenarioWorld, t: Target): Promise<AxNode> {
  const objectId = await objectIdOf(w, t, true);
  const { nodes } = await cdp(w).send('Accessibility.getPartialAXTree', { objectId, fetchRelatives: false });
  const n = nodes[0] as AxNode | undefined;
  if (!n) throw new Error(`${t.raw} has no accessibility node`);
  return n;
}

export const prop = (n: AxNode, name: string): unknown => n.properties?.find((p) => p.name === name)?.value.value;

/** The whole tree, in reading order (depth first), ignored nodes included. */
export async function readingOrder(w: ScenarioWorld): Promise<AxNode[]> {
  const { nodes } = (await cdp(w).send('Accessibility.getFullAXTree', {})) as { nodes: AxNode[] };
  const byId = new Map(nodes.map((n) => [n.nodeId, n]));
  const root = nodes.find((n) => !n.parentId || !byId.has(n.parentId));
  const out: AxNode[] = [];
  const visit = (n: AxNode): void => {
    out.push(n);
    for (const c of n.childIds ?? []) {
      const child = byId.get(c);
      if (child) visit(child);
    }
  };
  if (root) visit(root);
  return out;
}

/** The DOM node id of a target's element, to find it in the tree. */
export async function backendIdOf(w: ScenarioWorld, t: Target): Promise<number> {
  const objectId = await objectIdOf(w, t, false);
  const { node } = await cdp(w).send('DOM.describeNode', { objectId });
  return node.backendNodeId;
}

/** The reading position of a target: the first node of its subtree that is not ignored, or null
 *  when nothing of it is announced. */
export function firstAnnounced(order: AxNode[], backendId: number): number | null {
  const start = order.findIndex((n) => n.backendDOMNodeId === backendId);
  if (start < 0) return null;
  const inside = new Set<string>([order[start]!.nodeId]);
  for (let i = start; i < order.length; i += 1) {
    const n = order[i]!;
    if (i > start && !(n.parentId && inside.has(n.parentId))) break;
    inside.add(n.nodeId);
    if (!n.ignored) return i;
  }
  return null;
}
