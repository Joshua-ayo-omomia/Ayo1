export type CalculationResult =
  | { ok: true; value: number; formatted: string }
  | { ok: false; error: string };

export interface HistoryEntry {
  expression: string;
  result: string;
}

export interface CalculatorState {
  expression: string;
  result: string | null;
  error: string | null;
  justEvaluated: boolean;
  history: HistoryEntry[];
}

export type CalculatorAction =
  | { type: 'digit'; digit: string }
  | { type: 'decimal' }
  | { type: 'operator'; operator: string }
  | { type: 'openParen' }
  | { type: 'closeParen' }
  | { type: 'sqrt' }
  | { type: 'square' }
  | { type: 'percent' }
  | { type: 'toggleSign' }
  | { type: 'backspace' }
  | { type: 'clear' }
  | { type: 'equals' }
  | { type: 'clearHistory' }
  | { type: 'restoreHistory'; expression: string; result: string }
  | { type: 'hydrateHistory'; history: HistoryEntry[] };

type Operator = '+' | '-' | '*' | '/' | '^';

type Token =
  | { type: 'number'; value: number }
  | { type: 'operator'; value: Operator }
  | { type: 'lparen' }
  | { type: 'rparen' }
  | { type: 'percent' }
  | { type: 'sqrt' };

type Node =
  | { type: 'number'; value: number }
  | { type: 'unary'; operator: '+' | '-'; operand: Node }
  | { type: 'binary'; operator: Operator; left: Node; right: Node }
  | { type: 'percent'; operand: Node }
  | { type: 'sqrt'; operand: Node };

export const MAX_HISTORY = 12;
export const HISTORY_STORAGE_KEY = 'bla-calculator-history';

const BINARY_OPERATORS = ['+', '−', '×', '÷', '^'];

export const initialCalculatorState: CalculatorState = {
  expression: '',
  result: null,
  error: null,
  justEvaluated: false,
  history: [],
};

function fail(message: string): never {
  throw new Error(message);
}

function tokenize(expression: string): Token[] {
  const tokens: Token[] = [];
  let index = 0;
  while (index < expression.length) {
    const char = expression[index];
    if (/\s/.test(char)) {
      index += 1;
      continue;
    }
    if (char === '√') {
      tokens.push({ type: 'sqrt' });
      index += 1;
      continue;
    }
    if (/[0-9.]/.test(char)) {
      const match = expression.slice(index).match(/^(?:\d+(?:\.\d*)?|\.\d+)/);
      if (!match) fail('Invalid number');
      const value = Number(match[0]);
      if (!Number.isFinite(value)) fail('Invalid number');
      index += match[0].length;
      if (expression[index] === '.') fail('Invalid number');
      tokens.push({ type: 'number', value });
      continue;
    }
    if (char === '+' || char === '-' || char === '*' || char === '/' || char === '^') {
      tokens.push({ type: 'operator', value: char });
      index += 1;
      continue;
    }
    if (char === '(') {
      tokens.push({ type: 'lparen' });
      index += 1;
      continue;
    }
    if (char === ')') {
      tokens.push({ type: 'rparen' });
      index += 1;
      continue;
    }
    if (char === '%') {
      tokens.push({ type: 'percent' });
      index += 1;
      continue;
    }
    fail('Invalid character');
  }
  if (tokens.length === 0) fail('Enter an expression');
  return tokens;
}

function withImplicitMultiplication(tokens: Token[]): Token[] {
  const result: Token[] = [];
  for (const token of tokens) {
    const previous = result[result.length - 1];
    const previousEndsValue =
      previous?.type === 'number' || previous?.type === 'rparen' || previous?.type === 'percent';
    const currentStartsValue =
      token.type === 'number' || token.type === 'lparen' || token.type === 'sqrt';
    if (previousEndsValue && currentStartsValue) {
      if (previous?.type === 'number' && token.type === 'number') fail('Invalid number');
      result.push({ type: 'operator', value: '*' });
    }
    result.push(token);
  }
  return result;
}

class Parser {
  private index = 0;
  private readonly tokens: Token[];

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  parse(): Node {
    const node = this.parseAdditive();
    if (this.index < this.tokens.length) fail('Check your expression');
    return node;
  }

  private peek(): Token | undefined {
    return this.tokens[this.index];
  }

  private consume(): Token {
    const token = this.tokens[this.index];
    if (!token) fail('Incomplete expression');
    this.index += 1;
    return token;
  }

  private peekOperator(): Operator | null {
    const token = this.peek();
    return token?.type === 'operator' ? token.value : null;
  }

  private parseAdditive(): Node {
    let left = this.parseMultiplicative();
    let operator = this.peekOperator();
    while (operator === '+' || operator === '-') {
      this.consume();
      left = { type: 'binary', operator, left, right: this.parseMultiplicative() };
      operator = this.peekOperator();
    }
    return left;
  }

  private parseMultiplicative(): Node {
    let left = this.parseUnary();
    let operator = this.peekOperator();
    while (operator === '*' || operator === '/') {
      this.consume();
      left = { type: 'binary', operator, left, right: this.parseUnary() };
      operator = this.peekOperator();
    }
    return left;
  }

  private parseUnary(): Node {
    const operator = this.peekOperator();
    if (operator === '+' || operator === '-') {
      this.consume();
      return { type: 'unary', operator, operand: this.parseUnary() };
    }
    return this.parsePower();
  }

  private parsePower(): Node {
    let base = this.parsePostfix();
    if (this.peekOperator() === '^') {
      this.consume();
      base = { type: 'binary', operator: '^', left: base, right: this.parseUnary() };
    }
    return base;
  }

  private parsePostfix(): Node {
    let node = this.parsePrimary();
    while (this.peek()?.type === 'percent') {
      this.consume();
      node = { type: 'percent', operand: node };
    }
    return node;
  }

  private parsePrimary(): Node {
    const token = this.peek();
    if (!token) fail('Incomplete expression');
    if (token.type === 'number') {
      this.consume();
      return { type: 'number', value: token.value };
    }
    if (token.type === 'sqrt') {
      this.consume();
      if (this.peek()?.type !== 'lparen') fail('Expected ( after √');
      this.consume();
      const node = this.parseAdditive();
      if (this.peek()?.type !== 'rparen') fail('Missing closing parenthesis');
      this.consume();
      return { type: 'sqrt', operand: node };
    }
    if (token.type === 'lparen') {
      this.consume();
      const node = this.parseAdditive();
      if (this.peek()?.type !== 'rparen') fail('Missing closing parenthesis');
      this.consume();
      return node;
    }
    fail('Check your expression');
  }
}

function evaluateNode(node: Node): number {
  switch (node.type) {
    case 'number':
      return node.value;
    case 'unary':
      return node.operator === '-' ? -evaluateNode(node.operand) : evaluateNode(node.operand);
    case 'percent':
      return evaluateNode(node.operand) / 100;
    case 'sqrt': {
      const value = evaluateNode(node.operand);
      if (value < 0) fail('Cannot take the square root of a negative number');
      return Math.sqrt(value);
    }
    case 'binary': {
      if (node.operator === '+' || node.operator === '-') {
        const left = evaluateNode(node.left);
        const right =
          node.right.type === 'percent'
            ? left * (evaluateNode(node.right.operand) / 100)
            : evaluateNode(node.right);
        return node.operator === '+' ? left + right : left - right;
      }
      const left = evaluateNode(node.left);
      const right = evaluateNode(node.right);
      if (node.operator === '*') return left * right;
      if (node.operator === '/') {
        if (right === 0) fail('Cannot divide by zero');
        return left / right;
      }
      return Math.pow(left, right);
    }
  }
}

export function formatResult(value: number): string {
  if (!Number.isFinite(value)) fail('Result is too large');
  const normalized = Object.is(value, -0) ? 0 : value;
  const rounded = Number.parseFloat(normalized.toPrecision(12));
  if (rounded === 0) return '0';
  const absolute = Math.abs(rounded);
  if (absolute >= 1e12 || absolute < 1e-6) {
    return rounded.toExponential(8).replace(/\.?0+e/, 'e').replace('e+', 'e');
  }
  return String(rounded);
}

export function evaluateExpression(expression: string): CalculationResult {
  try {
    const normalized = expression
      .replace(/×/g, '*')
      .replace(/÷/g, '/')
      .replace(/[−–—]/g, '-')
      .trim();
    const tokens = withImplicitMultiplication(tokenize(normalized));
    const value = evaluateNode(new Parser(tokens).parse());
    if (!Number.isFinite(value)) fail('Result is too large');
    return { ok: true, value, formatted: formatResult(value) };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Check your expression',
    };
  }
}

export function appendDigit(expression: string, digit: string): string {
  if (!expression) return digit;
  if (expression === '0') return digit;
  if (expression === '−0') return `−${digit}`;
  const last = expression.slice(-1);
  return last === ')' || last === '%' ? `${expression}×${digit}` : `${expression}${digit}`;
}

export function appendDecimal(expression: string): string {
  if (!expression) return '0.';
  const trailing = expression.match(/(\d*\.?\d*)$/)?.[0] ?? '';
  if (trailing.includes('.')) return expression;
  const last = expression.slice(-1);
  if (last === ')' || last === '%') return `${expression}×0.`;
  if (BINARY_OPERATORS.includes(last) || last === '(') return `${expression}0.`;
  return `${expression}.`;
}

export function appendOperator(expression: string, operator: string): string {
  if (!expression) return operator === '−' ? '−' : '';
  if (expression === '−') return operator === '−' ? '−' : '';
  const last = expression.slice(-1);
  if (BINARY_OPERATORS.includes(last)) return `${expression.slice(0, -1)}${operator}`;
  if (last === '(') return operator === '−' ? `${expression}−` : expression;
  return `${expression}${operator}`;
}

export function appendOpenParen(expression: string): string {
  if (!expression) return '(';
  const last = expression.slice(-1);
  return /\d/.test(last) || last === ')' || last === '%' ? `${expression}×(` : `${expression}(`;
}

export function appendCloseParen(expression: string): string {
  if (!expression) return expression;
  const open = (expression.match(/\(/g) ?? []).length;
  const close = (expression.match(/\)/g) ?? []).length;
  if (close >= open) return expression;
  const last = expression.slice(-1);
  return BINARY_OPERATORS.includes(last) || last === '(' ? expression : `${expression})`;
}

export function appendSqrt(expression: string): string {
  if (!expression) return '√(';
  const last = expression.slice(-1);
  return /\d/.test(last) || last === ')' || last === '%' ? `${expression}×√(` : `${expression}√(`;
}

export function appendSquare(expression: string): string {
  if (!expression) return expression;
  const last = expression.slice(-1);
  return BINARY_OPERATORS.includes(last) || last === '(' ? expression : `${expression}^2`;
}

export function appendPercent(expression: string): string {
  if (!expression) return expression;
  const last = expression.slice(-1);
  return BINARY_OPERATORS.includes(last) || last === '(' || last === '%'
    ? expression
    : `${expression}%`;
}

export function removeLastToken(expression: string): string {
  return expression.endsWith('√(') ? expression.slice(0, -2) : expression.slice(0, -1);
}

export function toggleSign(expression: string): string {
  if (!expression) return '−';
  if (expression === '−') return '';
  const negatedGroup = expression.match(/\(−(\d*\.?\d+)\)$/);
  if (negatedGroup && negatedGroup.index !== undefined) {
    const before = negatedGroup.index > 0 ? expression[negatedGroup.index - 1] : '';
    const replacement = before === '√' ? `(${negatedGroup[1]})` : negatedGroup[1];
    return `${expression.slice(0, negatedGroup.index)}${replacement}`;
  }
  if (/^−\d*\.?\d+$/.test(expression)) return expression.slice(1);
  const trailing = expression.match(/(\d*\.?\d+)$/);
  if (!trailing || trailing.index === undefined) return expression;
  const start = trailing.index;
  const before = start > 0 ? expression[start - 1] : '';
  if (before === '−' && (start === 1 || /[+\-×÷^(]/.test(expression[start - 2] ?? ''))) {
    return `${expression.slice(0, start - 1)}${expression.slice(start)}`;
  }
  if (start === 0) return `−${trailing[0]}`;
  return `${expression.slice(0, start)}(−${trailing[0]})`;
}

function cleanState(state: CalculatorState): CalculatorState {
  return { ...state, expression: '', result: null, error: null, justEvaluated: false };
}

function withExpression(state: CalculatorState, expression: string): CalculatorState {
  return { ...state, expression, result: null, error: null, justEvaluated: false };
}

function displayMinus(value: string): string {
  return value.replace(/^-/, '−');
}

export function calculatorReducer(
  state: CalculatorState,
  action: CalculatorAction
): CalculatorState {
  if (
    state.error &&
    !['clear', 'backspace', 'equals', 'clearHistory', 'hydrateHistory', 'restoreHistory'].includes(
      action.type
    )
  ) {
    state = cleanState(state);
  }

  switch (action.type) {
    case 'digit': {
      const next = state.justEvaluated ? cleanState(state) : state;
      return withExpression(next, appendDigit(next.expression, action.digit));
    }
    case 'decimal': {
      const next = state.justEvaluated ? cleanState(state) : state;
      return withExpression(next, appendDecimal(next.expression));
    }
    case 'operator': {
      const base =
        state.justEvaluated && state.result !== null
          ? displayMinus(state.result)
          : state.expression;
      const expression = appendOperator(base, action.operator);
      return expression ? withExpression(state, expression) : state;
    }
    case 'openParen': {
      const next = state.justEvaluated ? cleanState(state) : state;
      return withExpression(next, appendOpenParen(next.expression));
    }
    case 'closeParen': {
      if (state.justEvaluated) return state;
      const expression = appendCloseParen(state.expression);
      return expression === state.expression ? state : withExpression(state, expression);
    }
    case 'sqrt': {
      const expression =
        state.justEvaluated && state.result !== null
          ? `√(${displayMinus(state.result)})`
          : appendSqrt(state.expression);
      return expression === state.expression ? state : withExpression(state, expression);
    }
    case 'square': {
      const expression =
        state.justEvaluated && state.result !== null
          ? `${displayMinus(state.result)}^2`
          : appendSquare(state.expression);
      return expression === state.expression ? state : withExpression(state, expression);
    }
    case 'percent': {
      const expression =
        state.justEvaluated && state.result !== null
          ? `${displayMinus(state.result)}%`
          : appendPercent(state.expression);
      return expression === state.expression ? state : withExpression(state, expression);
    }
    case 'toggleSign': {
      if (state.justEvaluated && state.result !== null) {
        const value = Number(state.result);
        if (!Number.isFinite(value)) return state;
        return withExpression(state, displayMinus(formatResult(-value)));
      }
      const expression = toggleSign(state.expression);
      return expression === state.expression ? state : withExpression(state, expression);
    }
    case 'backspace':
      return state.justEvaluated
        ? cleanState(state)
        : withExpression(state, removeLastToken(state.expression));
    case 'clear':
      return cleanState(state);
    case 'equals': {
      if (!state.expression || state.justEvaluated) return state;
      const evaluation = evaluateExpression(state.expression);
      if (!evaluation.ok) {
        return { ...state, result: null, error: evaluation.error, justEvaluated: false };
      }
      const entry: HistoryEntry = {
        expression: state.expression,
        result: evaluation.formatted,
      };
      const history = [
        entry,
        ...state.history.filter(
          (item) => !(item.expression === entry.expression && item.result === entry.result)
        ),
      ].slice(0, MAX_HISTORY);
      return {
        ...state,
        result: evaluation.formatted,
        error: null,
        justEvaluated: true,
        history,
      };
    }
    case 'clearHistory':
      return { ...state, history: [] };
    case 'restoreHistory':
      return {
        ...state,
        expression: action.expression,
        result: action.result,
        error: null,
        justEvaluated: true,
      };
    case 'hydrateHistory':
      return { ...state, history: action.history.slice(0, MAX_HISTORY) };
    default:
      return state;
  }
}
