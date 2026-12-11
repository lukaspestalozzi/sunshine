/**
 * Where a horizon's tiles came from, for the debug box's `Horizon tiles` line (DEBUG-5, WEB-20).
 */
import { describe, expect, it } from 'vitest';
import { createTileLedger } from '../../../src/app/tile-ledger';

const FILE = { status: 200, bytes: new Uint8Array([1]) } as const;

describe('the tile ledger (DEBUG-5)', () => {
  it('counts held files from before the computation as memory, later ones as network', () => {
    const ledger = createTileLedger();
    ledger.open('horizon#1', 5);
    ledger.note('horizon#1', '12/1/1', FILE, 5);
    ledger.note('horizon#1', '12/1/2', FILE, 6);
    ledger.note('horizon#1', '14/1/1', FILE, null);
    ledger.note('horizon#1', '14/1/2', { status: 404 }, 3);
    ledger.note('horizon#1', '14/1/3', { status: 'error', message: 'HTTP 500' }, null);
    expect(ledger.close('horizon#1')).toEqual({ total: 5, network: 2, memory: 1, unavailable: 2 });
  });

  it('counts each tile once, by its first answer, with the worker’s cached tiles as memory', () => {
    const ledger = createTileLedger();
    ledger.open('horizon#2', 0);
    ledger.note('horizon#2', '12/1/1', FILE, null);
    ledger.note('horizon#2', '12/1/1', FILE, 1);
    expect(ledger.close('horizon#2', ['12/1/1', '10/1/1'])).toEqual({
      total: 2,
      network: 1,
      memory: 1,
      unavailable: 0,
    });
  });

  it('keeps only the needs it has open', () => {
    const ledger = createTileLedger();
    ledger.note('overlay#1', '12/1/1', FILE, null);
    expect(ledger.close('overlay#1')).toBeUndefined();
    ledger.open('horizon#3', 0);
    expect(ledger.close('horizon#3')).toEqual({ total: 0, network: 0, memory: 0, unavailable: 0 });
    expect(ledger.close('horizon#3')).toBeUndefined();
  });
});
