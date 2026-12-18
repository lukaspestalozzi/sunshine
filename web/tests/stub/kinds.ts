// The stub's elements (D6.2): which HTML element stands for which test id. The stub has every
// web test id and no behaviour; the kinds follow the contract of D8, so that a step definition
// meets the element kind that the app will have.

export interface Kind {
  readonly tag: string;
  readonly attrs?: Readonly<Record<string, string>>;
}

const BUTTON: Kind = { tag: 'button', attrs: { type: 'button' } };
const SWITCH: Kind = { tag: 'button', attrs: { type: 'button', role: 'switch', 'aria-checked': 'false' } };
const RADIO: Kind = { tag: 'button', attrs: { type: 'button', role: 'radio', 'aria-checked': 'false' } };
const SLIDER: Kind = { tag: 'input', attrs: { type: 'range', min: '0', max: '100', value: '50' } };
const DIALOG: Kind = { tag: 'dialog', attrs: { open: '' } };

/** The first row whose pattern matches the id gives the kind; an id that no row matches is a `div`. */
const TABLE: readonly (readonly [RegExp, Kind])[] = [
  [/^(setting-keep-screen-on|debug-switch-.+)$/, SWITCH],
  [/^(setting-overlay-opacity|custom-sun-shade-cell|custom-sun-shade-step)$/, SLIDER],
  [/^(overlay-option-.+|choice-option-.+)$/, RADIO],
  [/^overlay-toggle$/, { tag: 'div', attrs: { role: 'radiogroup' } }],
  [/^(date-dialog|time-dialog|choice-dialog)$/, DIALOG],
  [/^search-field$/, { tag: 'input', attrs: { type: 'search' } }],
  [/^(overlay-layer)$/, { tag: 'canvas' }],
  [/^time-tape$/, { tag: 'div', attrs: { role: 'slider', tabindex: '0' } }],
  [/^map$/, { tag: 'div', attrs: { role: 'application', tabindex: '0' } }],
  [/^search-results$/, { tag: 'ul' }],
  [/^search-recent-heading$/, { tag: 'h2' }],
  [/-title$/, { tag: 'h1' }],
  [/^settings-section-.+$/, { tag: 'h2' }],
  [/(-button|-back|-ok|-cancel|-got-it|-clear)$/, BUTTON],
  [/^(details-toggle|coordinates-label|selected-time|search-result-\d+|search-recent-\d+)$/, BUTTON],
  [
    /^(setting-(coordinates|start-at|shade-resolution|custom-resolution|reuse-searches)|about-open-source-licences)$/,
    BUTTON,
  ],
  [/(-value|-text|-swatch|-distance|-line|-note|-message)$/, { tag: 'span' }],
];

export function kindOf(id: string): Kind {
  for (const [pattern, kind] of TABLE) if (pattern.test(id)) return kind;
  return { tag: 'div' };
}

/** A listed id as one element carries it: the first of a repeated element, and an option named `option`. */
export function instanceOf(listed: string): string {
  return listed.replaceAll('<n>', '1').replaceAll('<option>', 'option');
}
