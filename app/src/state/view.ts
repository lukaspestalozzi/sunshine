import { signal } from '@preact/signals';
import { ALPS_OVERVIEW, type Camera } from '../core/map';

/** What the map shows. Its position is the selected location (VIEW-7). */
export const camera = signal<Camera>(ALPS_OVERVIEW);
