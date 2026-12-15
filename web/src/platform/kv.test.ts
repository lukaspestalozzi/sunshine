import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createKeyValue } from './kv.ts';

function storage(faults: { read?: boolean; write?: boolean } = {}) {
  const map = new Map<string, string>();
  const s = {
    map,
    faults,
    getItem(key: string): string | null {
      if (s.faults.read) throw new DOMException('refused', 'SecurityError');
      return map.get(key) ?? null;
    },
    setItem(key: string, value: string): void {
      if (s.faults.write) throw new DOMException('full', 'QuotaExceededError');
      map.set(key, value);
    },
    removeItem(key: string): void {
      if (s.faults.write) throw new DOMException('refused', 'SecurityError');
      map.delete(key);
    },
  };
  return s;
}

test('values are kept, read and removed; the probe leaves nothing behind', () => {
  const s = storage();
  const kv = createKeyValue(() => s as unknown as Storage);
  assert.equal(kv.available, true);
  assert.equal(s.map.size, 0);
  assert.equal(kv.get('sunshine.a'), null);
  assert.equal(kv.set('sunshine.a', '1'), true);
  assert.equal(kv.get('sunshine.a'), '1');
  assert.equal(kv.remove('sunshine.a'), true);
  assert.equal(kv.get('sunshine.a'), null);
});

test('where reading localStorage itself throws, nothing is available and every call is safe', () => {
  const kv = createKeyValue(() => {
    throw new DOMException('refused', 'SecurityError');
  });
  assert.equal(kv.available, false);
  assert.equal(kv.get('a'), null);
  assert.equal(kv.set('a', '1'), false);
  assert.equal(kv.remove('a'), false);
});

test('where writing throws, storage is not available; reading still works', () => {
  const s = storage({ write: true });
  s.map.set('a', 'kept');
  const kv = createKeyValue(() => s as unknown as Storage);
  assert.equal(kv.available, false);
  assert.equal(kv.get('a'), 'kept');
  assert.equal(kv.set('a', '2'), false);
  assert.equal(kv.remove('a'), false);
  assert.equal(s.map.get('a'), 'kept');
});

test('a fault that begins later is safe too', () => {
  const s = storage();
  const kv = createKeyValue(() => s as unknown as Storage);
  kv.set('a', '1');
  s.faults.read = true;
  s.faults.write = true;
  assert.equal(kv.available, true);
  assert.equal(kv.get('a'), null);
  assert.equal(kv.set('a', '2'), false);
  assert.equal(kv.remove('a'), false);
});
