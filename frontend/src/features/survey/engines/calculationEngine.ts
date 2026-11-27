import type { SurveyAnswers, SurveyDefinition } from "@/redux/types/survey";

type Token =
  | { type: "NUM"; value: number }
  | { type: "ID"; value: string }
  | { type: "OP"; value: string }
  | { type: "CMP"; value: string };

const tokenize = (expr: string): Token[] => {
  const tokens: Token[] = [];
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
        throw new Error(`Unexpected '${ch}'`);
      }
      continue;
    }
    throw new Error(`Unsupported '${ch}'`);
  }
  return tokens;
};

const toNum = (v: unknown): number => {
  if (v === undefined || v === null || v === "") return 0;
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const flattenNums = (args: unknown[]): number[] => {
  const out: number[] = [];
  for (const a of args) {
    if (Array.isArray(a)) out.push(...a.map(toNum));
    else out.push(toNum(a));
  }
  return out;
};

const FUNCTIONS: Record<string, (...args: unknown[]) => number> = {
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
  IF: (cond, a, b) => (cond ? toNum(a) : toNum(b)),
  DATEDIFF: (d1, d2) => {
    const t1 = Date.parse(String(d1));
    const t2 = Date.parse(String(d2));
    if (Number.isNaN(t1) || Number.isNaN(t2)) return 0;
    return Math.round((t2 - t1) / (1000 * 60 * 60 * 24));
  },
};

export function evaluateFormula(formula: string | undefined, answers: SurveyAnswers): number | null {
  if (!formula || !formula.trim()) return null;
  try {
    const tokens = tokenize(formula);
    let pos = 0;
    const peek = () => tokens[pos];
    const consume = () => tokens[pos++];

    const resolveId = (id: string): number | number[] => {
      if (id.includes(".")) {
        const [groupKey, childKey] = id.split(".");
        const groupVal = answers[groupKey];
        if (Array.isArray(groupVal)) return groupVal.map((row) => toNum(row?.[childKey]));
        return 0;
      }
      return toNum(answers[id]);
    };

    const parseComparison = (): number => {
      let left = parseExpr();
      while (peek()?.type === "CMP") {
        const op = consume().value as string;
        const right = parseExpr();
        if (op === ">") left = left > right ? 1 : 0;
        else if (op === ">=") left = left >= right ? 1 : 0;
        else if (op === "<") left = left < right ? 1 : 0;
        else if (op === "<=") left = left <= right ? 1 : 0;
        else if (op === "==") left = left === right ? 1 : 0;
        else if (op === "!=") left = left !== right ? 1 : 0;
      }
      return left;
    };

    const parseExpr = (): number => {
      let left = parseTerm();
      while (peek()?.type === "OP" && (peek()!.value === "+" || peek()!.value === "-")) {
        const op = consume().value;
        const right = parseTerm();
        left = op === "+" ? left + right : left - right;
      }
      return left;
    };

    const parseTerm = (): number => {
      let left = parseUnary();
      while (peek()?.type === "OP" && ["*", "/", "%"].includes(String(peek()!.value))) {
        const op = consume().value;
        const right = parseUnary();
        if (op === "*") left = left * right;
        else if (op === "/") left = right === 0 ? 0 : left / right;
        else left = right === 0 ? 0 : left % right;
      }
      return left;
    };

    const parseUnary = (): number => {
      if (peek()?.type === "OP" && peek()!.value === "-") {
        consume();
        return -parsePrimary();
      }
      return parsePrimary();
    };

    const parsePrimary = (): number => {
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
        if (peek()?.type === "OP" && peek()!.value === "(") {
          consume();
          const args: unknown[] = [];
          while (peek() && peek()!.value !== ")") {
            if (String(tok.value).toUpperCase() === "DATEDIFF" && peek()?.type === "ID") {
              const id = String(consume().value);
              args.push(answers[id] ?? "");
            } else {
              args.push(parseComparison());
            }
            if (peek()?.value === ",") consume();
          }
          if (peek()?.value === ")") consume();
          const fn = FUNCTIONS[String(tok.value).toUpperCase()];
          return fn ? fn(...args) : 0;
        }
        const resolved = resolveId(tok.value);
        return Array.isArray(resolved) ? resolved.reduce((s, x) => s + x, 0) : resolved;
      }
      return 0;
    };

    const result = parseComparison();
    if (!Number.isFinite(result)) return 0;
    return Math.round(result * 10000) / 10000;
  } catch {
    return null;
  }
}

export function recalculateFormAnswers(
  definition: SurveyDefinition,
  initialAnswers: SurveyAnswers,
): SurveyAnswers {
  const answers = { ...initialAnswers };
  const calcFields = definition.sections
    .flatMap((s) => s.questions)
    .filter((q) => q.type === "calculated" && q.calculation?.formula);

  for (let pass = 0; pass < 3; pass += 1) {
    for (const q of calcFields) {
      if (!q.calculation?.formula) continue;
      const val = evaluateFormula(q.calculation.formula, answers);
      if (val !== null) answers[q.key] = val;
    }
  }
  return answers;
}
