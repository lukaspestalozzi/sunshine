import { readFileSync } from 'node:fs';
import type { Locator } from '@playwright/test';

const design = readFileSync(
  new URL('../../../_bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md', import.meta.url),
  'utf8',
);
/** A value of the head of DESIGN.md, such as `paper` or `attribution`. */
const value = (name: string) => new RegExp(`^  '?${name}'?: (.+)$`, 'm').exec(design)?.[1] as string;
export const colour = (name: string) => {
  const hex = value(name).replace(/['#]/g, '');
  return `rgb(${[0, 2, 4].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;
};
export const size = (name: string, part: string) => new RegExp(`${part}: ([\\w.]+)`).exec(value(name))?.[1];

export const styles = (locator: Locator, names: string[]) =>
  locator.evaluate((element, wanted) => {
    const style = getComputedStyle(element);
    return Object.fromEntries(wanted.map((name) => [name, style.getPropertyValue(name)]));
  }, names);
