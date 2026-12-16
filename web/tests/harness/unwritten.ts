// What a part of the world answers while the package that owns it has not written it: an error
// that names the package, so that a step which needs the part fails with its reason.

/** A member of a part that a later package writes: calling it fails the step. */
export function unwritten(part: string, pkg: string): (...args: never[]) => never {
  return () => {
    throw new Error(`the harness's ${part} is not written yet (package ${pkg})`);
  };
}
