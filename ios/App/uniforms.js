// For the simulator alone. GitHub's Macs are virtual, and when WebGL 2 uses a uniform block, their graphics
// driver aborts and WebKit's drawing process with it, so the map stays empty (macOS 15 and 26, December 2026).
// Here plain uniforms with the same names and values stand in for the blocks.
(() => {
  const gl = WebGL2RenderingContext.prototype;
  // The size and the alignment of std140 in words, and how a member is set.
  const TYPES = {
    float: [1, 1, 'uniform1fv'],
    int: [1, 1, 'uniform1iv'],
    vec2: [2, 2, 'uniform2fv'],
    vec4: [4, 4, 'uniform4fv'],
    mat4: [16, 4, 'uniformMatrix4fv'],
  };
  const INVALID_INDEX = 0xffffffff;
  const blocksOf = new WeakMap(); // shader or program: Map of block name to its members
  const bindings = new WeakMap(); // program: the binding of each block
  const values = new WeakMap(); // buffer: its words
  const set = new WeakMap(); // program: what its uniforms hold
  const bound = [];
  let buffer = null;
  let program = null;

  const replace = (name, call) => {
    const real = gl[name];
    gl[name] = function (...args) {
      return call.call(this, (...changed) => real.apply(this, changed), ...args);
    };
  };

  replace('shaderSource', (real, shader, source) => {
    const blocks = new Map();
    blocksOf.set(shader, blocks);
    const plain = source.replace(/layout\s*\(std140\)\s*uniform\s+(\w+)\s*\{([^}]*)\}\s*;/g, (_, name, body) => {
      let words = 0;
      const members = body.split(';').map((line) => line.trim()).filter(Boolean).map((line) => {
        const [type, member] = line.split(/\s+/).slice(-2);
        const [size, alignment, setter] = TYPES[type];
        const start = Math.ceil(words / alignment) * alignment;
        words = start + size;
        return { line, member, setter, start, end: words };
      });
      blocks.set(name, members);
      return members.map(({ line }) => `uniform ${line};`).join('');
    });
    real(shader, plain);
  });
  replace('attachShader', (real, target, shader) => {
    blocksOf.set(target, new Map([...(blocksOf.get(target) ?? []), ...blocksOf.get(shader)]));
    bindings.set(target, []);
    real(target, shader);
  });
  replace('linkProgram', (real, target) => {
    set.set(target, []);
    real(target);
  });
  replace('getUniformBlockIndex', (_, target, name) => {
    const index = [...blocksOf.get(target).keys()].indexOf(name);
    return index < 0 ? INVALID_INDEX : index;
  });
  replace('uniformBlockBinding', (_, target, index, binding) => {
    bindings.get(target)[index] = binding;
  });
  replace('useProgram', (real, target) => {
    program = target;
    real(target);
  });
  replace('bindBuffer', function (real, target, next) {
    if (target === this.UNIFORM_BUFFER) buffer = next;
    else real(target, next);
  });
  replace('bindBufferBase', function (real, target, index, next) {
    if (target === this.UNIFORM_BUFFER) buffer = bound[index] = next;
    else real(target, index, next);
  });
  replace('bufferData', function (real, target, data, ...rest) {
    if (target === this.UNIFORM_BUFFER) values.set(buffer, typeof data === 'number' ? new Float32Array(data / 4) : data.slice());
    else real(target, data, ...rest);
  });
  for (const draw of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) {
    replace(draw, function (real, ...args) {
      [...blocksOf.get(program).values()].forEach((members, index) => {
        const words = values.get(bound[bindings.get(program)[index] ?? 0]);
        if (!words || set.get(program)[index] === words) return;
        set.get(program)[index] = words;
        for (const { member, setter, start, end } of members) {
          const place = this.getUniformLocation(program, member);
          if (setter === 'uniformMatrix4fv') this[setter](place, false, words.subarray(start, end));
          else if (setter === 'uniform1iv') this[setter](place, new Int32Array(words.buffer, 4 * start, 1));
          else this[setter](place, words.subarray(start, end));
        }
      });
      real(...args);
    });
  }
})();
