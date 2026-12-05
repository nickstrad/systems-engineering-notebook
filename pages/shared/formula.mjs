// Tiny, dependency-free arithmetic formula parser shared by the build-time
// validator (scripts/validate-design.mjs) and the estimator widget.
// Grammar: numbers (1e6, 0.5), identifiers, + - * / ^, parentheses, unary
// minus, and calls to the functions in FUNCTIONS. No other syntax is allowed.

const FUNCTIONS = {
  min: Math.min,
  max: Math.max,
  ceil: Math.ceil,
  floor: Math.floor,
  round: Math.round,
  sqrt: Math.sqrt,
  log2: Math.log2,
  log10: Math.log10,
};

/** @param {string} src */
function tokenize(src) {
  const tokens = [];
  const re = /\s*(?:(\d+(?:\.\d+)?(?:e[+-]?\d+)?)|([A-Za-z_][A-Za-z0-9_]*)|(\S))/gy;
  let match;
  while (re.lastIndex < src.length && (match = re.exec(src))) {
    if (match[1] !== undefined) tokens.push({ kind: 'num', value: Number(match[1]) });
    else if (match[2] !== undefined) tokens.push({ kind: 'id', value: match[2] });
    else if (match[3] !== undefined) {
      if (!'+-*/^(),'.includes(match[3])) throw new Error(`unexpected character "${match[3]}"`);
      tokens.push({ kind: 'op', value: match[3] });
    }
  }
  return tokens;
}

/**
 * Parse a formula. Returns the identifiers it references and an evaluator.
 * @param {string} src
 * @returns {{ ok: true, vars: string[], evaluate: (env: Record<string, number>) => number } | { ok: false, error: string }}
 */
export function parseFormula(src) {
  let tokens;
  try {
    tokens = tokenize(src);
  } catch (error) {
    return { ok: false, error: /** @type {Error} */ (error).message };
  }
  let pos = 0;
  const vars = new Set();
  const peek = () => tokens[pos];
  const isOp = (value) => peek()?.kind === 'op' && peek().value === value;
  const expect = (value) => {
    if (!isOp(value)) throw new Error(`expected "${value}"`);
    pos++;
  };

  /** @returns {(env: Record<string, number>) => number} */
  const expr = () => {
    let left = term();
    while (isOp('+') || isOp('-')) {
      const op = tokens[pos++].value;
      const l = left, r = term();
      left = op === '+' ? (env) => l(env) + r(env) : (env) => l(env) - r(env);
    }
    return left;
  };
  const term = () => {
    let left = unary();
    while (isOp('*') || isOp('/')) {
      const op = tokens[pos++].value;
      const l = left, r = unary();
      left = op === '*' ? (env) => l(env) * r(env) : (env) => l(env) / r(env);
    }
    return left;
  };
  const unary = () => {
    if (isOp('-')) {
      pos++;
      const inner = unary();
      return (env) => -inner(env);
    }
    return power();
  };
  const power = () => {
    const base = primary();
    if (isOp('^')) {
      pos++;
      const exp = unary();
      return (env) => base(env) ** exp(env);
    }
    return base;
  };
  const primary = () => {
    const token = peek();
    if (!token) throw new Error('unexpected end of formula');
    pos++;
    if (token.kind === 'num') return () => token.value;
    if (token.kind === 'id') {
      if (isOp('(')) {
        const fn = FUNCTIONS[token.value];
        if (!fn) throw new Error(`unknown function "${token.value}"`);
        pos++;
        const args = [expr()];
        while (isOp(',')) {
          pos++;
          args.push(expr());
        }
        expect(')');
        return (env) => fn(...args.map((arg) => arg(env)));
      }
      vars.add(token.value);
      return (env) => env[token.value];
    }
    if (token.value === '(') {
      const inner = expr();
      expect(')');
      return inner;
    }
    throw new Error(`unexpected "${token.value}"`);
  };

  try {
    if (!tokens.length) throw new Error('empty formula');
    const evaluate = expr();
    if (pos < tokens.length) throw new Error(`unexpected "${tokens[pos].value}"`);
    return { ok: true, vars: [...vars], evaluate };
  } catch (error) {
    return { ok: false, error: /** @type {Error} */ (error).message };
  }
}
