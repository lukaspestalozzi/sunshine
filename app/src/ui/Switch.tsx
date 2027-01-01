import type { Signal } from '@preact/signals';

/** A row that switches something on and off. */
export function Switch({ name, setting }: { name: string; setting: Signal<boolean> }) {
  return (
    <button
      type="button"
      class="row"
      role="switch"
      aria-checked={setting.value}
      onClick={() => {
        setting.value = !setting.value;
      }}
    >
      <span>{name}</span>
      <span class="switch" />
    </button>
  );
}
