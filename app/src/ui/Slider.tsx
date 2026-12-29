interface SliderProps<T> {
  readonly name: string;
  /** From the left. */
  readonly values: readonly T[];
  readonly value: T;
  readonly text: (value: T) => string;
  readonly onChange: (value: T) => void;
}

/** A row with a slider that has a step for each value (DESIGN.md, Components). The slider itself says its name and value. */
export function Slider<T>({ name, values, value, text, onChange }: SliderProps<T>) {
  const last = values.length - 1;
  const at = values.indexOf(value);
  return (
    <div class="row slider">
      <p aria-hidden="true">
        <span>{name}</span> <span>{text(value)}</span>
      </p>
      <div class="bar">
        <span class="track" style={{ '--share': at / last }} />
        <input
          type="range"
          aria-label={name}
          aria-valuetext={text(value)}
          min={0}
          max={last}
          step={1}
          value={at}
          onInput={({ currentTarget }) => onChange(values[Number(currentTarget.value)] as T)}
        />
      </div>
    </div>
  );
}
