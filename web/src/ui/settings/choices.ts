/**
 * The choice entries of the Settings page (SET-3, SET-5 table; WEB-3: no `Browsed tiles limit` on
 * the website): label, test id and options in their order. Option ids are the option texts in
 * kebab case (UI-49): `Degrees, minutes, seconds` → `choice-option-degrees-minutes-seconds`.
 */
import type { Settings } from '../../core/settings/schema';
import {
  COORDINATE_FORMATS,
  REUSE_SEARCHES_OPTIONS,
  SHADE_RESOLUTIONS,
  START_AT_OPTIONS,
} from '../../core/settings/schema';

export type ChoiceName = 'coordinates' | 'startAt' | 'shadeResolution' | 'reuseSearches';

export interface Choice<K extends ChoiceName = ChoiceName> {
  readonly name: K;
  readonly label: string;
  readonly testId: string;
  readonly options: readonly Settings[K][];
}

export const CHOICES: { readonly [K in ChoiceName]: Choice<K> } = {
  coordinates: {
    name: 'coordinates',
    label: 'Coordinates',
    testId: 'setting-coordinates',
    options: COORDINATE_FORMATS,
  },
  startAt: { name: 'startAt', label: 'Start at', testId: 'setting-start-at', options: START_AT_OPTIONS },
  shadeResolution: {
    name: 'shadeResolution',
    label: 'Shade resolution',
    testId: 'setting-shade-resolution',
    options: SHADE_RESOLUTIONS,
  },
  reuseSearches: {
    name: 'reuseSearches',
    label: 'Reuse searches for',
    testId: 'setting-reuse-searches',
    options: REUSE_SEARCHES_OPTIONS,
  },
};

/** UI-49: a text in kebab case: lower case, every run of other characters than letters and digits one `-`. */
export function kebabCase(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
}

export function optionTestId(option: string): string {
  return `choice-option-${kebabCase(option)}`;
}
