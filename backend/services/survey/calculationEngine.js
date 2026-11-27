"use strict";

/**
 * Safe Expression Parser & Calculation Engine (NO eval / Function).
 * Supports: +, -, *, /, %, parentheses, numeric literals, field identifiers,
 * repeating-group references (groupKey.fieldKey), and functions:
 * SUM, AVG, MIN, MAX, ROUND, IF, DATEDIFF.
 */

const tokenize = (expr) => {
  const tokens = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let num = "";
      while (i < expr.length && /[0-9.]/.test(expr[i])) {
        num += expr[i];
        i += 1;
      }
      tokens.push({ type: "NUM", value: Number(num) });
      continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      let id = "";
      while (i < expr.length && /[A-Za-z0-9_.]/.test(expr[i])) {
        id += expr[i];
        i += 1;
      }
      tokens.push({ type: "ID", value: id });
      continue;
    }
    if (["+", "-", "*", "/", "%", "(", ")", ","].includes(ch)) {
      tokens.push({ type: "OP", value: ch });
      i += 1;
      continue;
    }
    if (ch === ">" || ch === "<" || ch === "=" || ch === "!") {
      const two = expr.slice(i, i + 2);
      if ([">=", "<=", "==", "!="].includes(two)) {
        tokens.push({ type: "CMP", value: two });
        i += 2;
      } else if (ch === ">" || ch === "<") {
        tokens.push({ type: "CMP", value: ch });
        i += 1;
      } else {
        throw new Error(`Unexpected character '${ch}'`);
      }
      continue;
    }
    throw new Error(`Unsupported character '${ch}' in formula`);
  }
  return tokens;
};

const toNum = (v) => {
  if (v === undefined || v === null || v === "") return 0;
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const resolveIdentifier = (id, answers) => {
  if (id.includes(".")) {
    const [groupKey, childKey] = id.split(".");
    const groupVal = answers?.[groupKey];
    if (Array.isArray(groupVal)) {
      return groupVal.map((row) => toNum(row?.[childKey]));
    }
    return 0;
  }
  return toNum(answers?.[id]);
};

const flattenNums = (args) => {
  const out = [];
  for (const a of args) {
    if (Array.isArray(a)) out.push(...a.map(toNum));
    else out.push(toNum(a));
  }
  return out;
};

const FUNCTIONS = {
  SUM: (...args) => flattenNums(args).reduce((s, x) => s + x, 0),
  AVG: (...args) => {
    const nums = flattenNums(args);
    return nums.length ? nums.reduce((s, x) => s + x, 0) / nums.length : 0;
  },
  MIN: (...args) => {
    const nums = flattenNums(args);
    return nums.length ? Math.min(...nums) : 0;
  },
  MAX: (...args) => {
    const nums = flattenNums(args);
    return nums.length ? Math.max(...nums) : 0;
  },
  ROUND: (val, decimals = 0) => {
    const factor = 10 ** Math.max(0, Math.min(6, Math.trunc(toNum(decimals))));
    return Math.round(toNum(val) * factor) / factor;
  },
  IF: (cond, a, b) => (cond ? a : b),
  DATEDIFF: (d1, d2) => {
    const t1 = Date.parse(String(d1));
    const t2 = Date.parse(String(d2));
    if (Number.isNaN(t1) || Number.isNaN(t2)) return 0;
    return Math.round((t2 - t1) / (1000 * 60 * 60 * 24));
  },
};

const evaluateFormula = (formula, answers = {}) => {
  if (!formula || typeof formula !== "string" || !formula.trim()) return null;
  try {
    const tokens = tokenize(formula);
    let pos = 0;
    const peek = () => tokens[pos];
    const consume = () => tokens[pos++];

    const parseComparison = () => {
      let left = parseExpr();
      while (peek()?.type === "CMP") {
        const op = consume().value;
        const right = parseExpr();
        if (op === ">") left = toNum(left) > toNum(right) ? 1 : 0;
        else if (op === ">=") left = toNum(left) >= toNum(right) ? 1 : 0;
        else if (op === "<") left = toNum(left) < toNum(right) ? 1 : 0;
        else if (op === "<=") left = toNum(left) <= toNum(right) ? 1 : 0;
        else if (op === "==") left = left === right ? 1 : 0;
        else if (op === "!=") left = left !== right ? 1 : 0;
      }
      return left;
    };

    const parseExpr = () => {
      let left = parseTerm();
      while (peek()?.type === "OP" && (peek().value === "+" || peek().value === "-")) {
        const op = consume().value;
        const right = parseTerm();
        left = op === "+" ? toNum(left) + toNum(right) : toNum(left) - toNum(right);
      }
      return left;
    };

    const parseTerm = () => {
      let left = parseUnary();
      while (peek()?.type === "OP" && ["*", "/", "%"].includes(peek().value)) {
        const op = consume().value;
        const right = toNum(parseUnary());
        if (op === "*") left = toNum(left) * right;
        else if (op === "/") left = right === 0 ? 0 : toNum(left) / right;
        else left = right === 0 ? 0 : toNum(left) % right;
      }
      return left;
    };

    const parseUnary = () => {
      if (peek()?.type === "OP" && peek().value === "-") {
        consume();
        return -toNum(parsePrimary());
      }
      return parsePrimary();
    };

    const parsePrimary = () => {
      const tok = peek();
      if (!tok) return 0;
      if (tok.type === "NUM") {
        consume();
        return tok.value;
      }
      if (tok.type === "OP" && tok.value === "(") {
        consume();
        const val = parseComparison();
        if (peek()?.value === ")") consume();
        return val;
      }
      if (tok.type === "ID") {
        consume();
        if (peek()?.type === "OP" && peek().value === "(") {
          consume();
          const args = [];
          while (peek() && peek().value !== ")") {
            // For DATEDIFF, pass raw string if identifier resolves to date string
            if (tok.value.toUpperCase() === "DATEDIFF" && peek()?.type === "ID") {
              const id = consume().value;
              args.push(answers?.[id] ?? "");
            } else {
              args.push(parseComparison());
            }
            if (peek()?.value === ",") consume();
          }
          if (peek()?.value === ")") consume();
          const fn = FUNCTIONS[tok.value.toUpperCase()];
          return fn ? fn(...args) : 0;
        }
        return resolveIdentifier(tok.value, answers);
      }
      return 0;
    };

    const result = parseComparison();
    if (typeof result === "number" && !Number.isFinite(result)) return 0;
    return typeof result === "number" ? Math.round(result * 10000) / 10000 : result;
  } catch {
    return null;
  }
};

/** Recalculates all calculated fields in a definition (up to 3 passes for chained formulas). */
const recalculateAnswers = (definition, initialAnswers = {}) => {
  const answers = { ...initialAnswers };
  const calcFields = [];
  for (const sec of definition.sections || []) {
    for (const q of sec.questions || []) {
      if (q.type === "calculated" && q.calculation?.formula) {
        calcFields.push(q);
      }
    }
  }
  for (let pass = 0; pass < 3; pass += 1) {
    for (const q of calcFields) {
      const val = evaluateFormula(q.calculation.formula, answers);
      if (val !== null) answers[q.key] = val;
    }
  }
  return answers;
};

module.exports = {
  evaluateFormula,
  recalculateAnswers,
};
