'use strict';

const MAX_EXPRESSION_LENGTH = 512;
const formatNumber = new Intl.NumberFormat('de-DE', { maximumSignificantDigits: 12 });
const mathError = message => { throw new Error(message); };

function factorial(number) {
  if (!Number.isInteger(number) || number < 0) mathError('Die Fakultät benötigt eine nichtnegative ganze Zahl.');
  if (number > 170) mathError('Die Zahl ist zu groß für die Fakultät.');
  let result = 1;
  for (let i = 2; i <= number; i++) result *= i;
  return result;
}

function countSelections(n, r, ordered) {
  if (!Number.isSafeInteger(n) || !Number.isSafeInteger(r) || r < 0 || r > n) {
    mathError('Für nCr und nPr müssen n und r ganze Zahlen mit 0 ≤ r ≤ n sein.');
  }
  const steps = ordered ? r : Math.min(r, n - r);
  let result = 1;
  for (let i = 1; i <= steps; i++) {
    result *= (n - steps + i) / (ordered ? 1 : i);
    if (!Number.isFinite(result)) mathError('Die Zahl ist zu groß für diesen Rechner.');
  }
  return Number.isSafeInteger(Math.round(result)) ? Math.round(result) : result;
}

function nthRoot(x, y) {
  if (y === 0) mathError('Der Wurzelexponent darf nicht 0 sein.');
  if (x < 0 && Number.isInteger(y) && Math.abs(y % 2) === 1) return -((-x) ** (1 / y));
  return x ** (1 / y);
}

const normalizeExpression = text => text.toLowerCase()
  .replace(/[−–]/g, '-').replace(/[×·]/g, '*').replace(/÷/g, '/')
  .replace(/π/g, 'pi').replace(/²/g, '^2').replace(/³/g, '^3').replace(/\*\*/g, '^');

function evaluateExpression(expression, { degrees = true, answer = 0 } = {}) {
  if (expression.length > MAX_EXPRESSION_LENGTH) mathError('Der Ausdruck darf höchstens 512 Zeichen lang sein.');
  const source = normalizeExpression(expression);
  const angle = x => degrees ? (x % 360) * Math.PI / 180 : x;
  const fromRadians = x => degrees ? x * 180 / Math.PI : x;
  const reciprocal = x => x === 0 ? mathError('Division durch 0 ist nicht möglich.') : 1 / x;
  const sin = x => {
    const a = angle(x);
    return a % Math.PI === 0 ? 0 : Math.sin(a);
  };
  const cos = x => {
    const a = angle(x);
    return Math.abs(a % Math.PI) === Math.PI / 2 ? 0 : Math.cos(a);
  };
  const unary = {
    sqrt: Math.sqrt, cbrt: Math.cbrt, ln: Math.log, log: Math.log10, exp: Math.exp,
    pow10: x => 10 ** x, abs: Math.abs, floor: Math.floor, ceil: Math.ceil, inv: reciprocal,
    sin, cos, tan: x => sin(x) * reciprocal(cos(x)),
    sec: x => reciprocal(cos(x)), csc: x => reciprocal(sin(x)),
    cot: x => cos(x) * reciprocal(sin(x)),
    asin: x => fromRadians(Math.asin(x)), acos: x => fromRadians(Math.acos(x)),
    atan: x => fromRadians(Math.atan(x)),
    sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
    asinh: Math.asinh, acosh: Math.acosh, atanh: Math.atanh
  };
  const binary = {
    root: nthRoot, ncr: (n, r) => countSelections(n, r, false),
    npr: (n, r) => countSelections(n, r, true)
  };
  const constants = { pi: Math.PI, e: Math.E, ans: answer };
  const tokens = source.match(/(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[+-]?\d+)?|[a-z][a-z0-9]*|[^\s]/g) ?? [];
  let cursor = 0;

  function consume(token) {
    if (tokens[cursor] !== token) return false;
    cursor++;
    return true;
  }

  function primary() {
    if (consume('(')) {
      const value = sum();
      closeParenthesis();
      return value;
    }
    const token = tokens[cursor++];
    if (token && /\d/.test(token) && /^[\d.,]/.test(token)) {
      const value = Number(token.replace(',', '.'));
      if (!Number.isFinite(value)) mathError('Die eingegebene Zahl ist zu groß.');
      return value;
    }
    if (Object.hasOwn(constants, token)) return constants[token];
    if (!Object.hasOwn(unary, token) && !Object.hasOwn(binary, token)) {
      return mathError(token ? 'Unbekannte Eingabe. Prüfe Zahlen, Operatoren und Funktionsnamen.' : 'Der Ausdruck ist unvollständig.');
    }
    if (!consume('(')) mathError('Funktionen benötigen eine öffnende Klammer.');
    const left = sum();
    let result;
    if (Object.hasOwn(binary, token)) {
      if (!consume(';')) mathError('Trenne die beiden Eingaben mit einem Semikolon (;).');
      result = binary[token](left, sum());
    } else {
      result = unary[token](left);
    }
    closeParenthesis();
    return result;
  }

  function closeParenthesis() {
    if (!consume(')') && cursor < tokens.length) mathError('Prüfe die Klammern im Ausdruck.');
  }

  function power() {
    let value = primary();
    while (tokens[cursor] === '!' || tokens[cursor] === '%') {
      value = tokens[cursor++] === '!' ? factorial(value) : value / 100;
    }
    return consume('^') ? value ** signed() : value;
  }

  function signed() {
    if (consume('-')) return -signed();
    if (consume('+')) return signed();
    return power();
  }

  function product() {
    let value = signed();
    while (cursor < tokens.length) {
      if (consume('*')) {
        value *= signed();
      } else if (tokens[cursor] === '/' || tokens[cursor] === 'mod') {
        const operator = tokens[cursor++];
        const divisor = signed();
        if (divisor === 0) mathError('Division durch 0 ist nicht möglich.');
        value = operator === '/' ? value / divisor : value % divisor;
      } else if (tokens[cursor] === '(' || /^[a-z]/.test(tokens[cursor])) {
        value *= signed();
      } else {
        break;
      }
    }
    return value;
  }

  function sum() {
    let value = product();
    while (tokens[cursor] === '+' || tokens[cursor] === '-') {
      const operator = tokens[cursor++];
      const term = product();
      value = operator === '+' ? value + term : value - term;
    }
    return value;
  }

  if (tokens.length === 0) mathError('Gib zuerst eine Rechnung ein.');
  const result = sum();
  if (cursor !== tokens.length) mathError('Prüfe die Eingabe und die Reihenfolge der Zeichen.');
  if (!Number.isFinite(result)) mathError('Das Ergebnis liegt außerhalb des reellen Zahlenbereichs oder ist zu groß.');
  return result;
}

const operationSuffix = /(?:[+−\-×*÷/^;(]|\bmod)\s*$/i;
const trailingValue = /(?:(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[+-]?\d+)?|π|pi|ans|e)(?:[!%²³])*$/i;

function operandStart(text) {
  const end = text.trimEnd().length;
  const operand = text.slice(0, end).replace(/[!%²³]+$/, '');
  let start = end;
  if (operand.endsWith(')')) {
    let depth = 1;
    for (let i = operand.length - 2; i >= 0; i--) {
      if (operand[i] === ')') depth++;
      if (operand[i] === '(' && --depth === 0) {
        const name = operand.slice(0, i).match(/\b[a-z][a-z0-9]*$/i)?.[0] ?? '';
        start = i - name.length;
        break;
      }
    }
  } else {
    const match = text.slice(0, end).match(trailingValue);
    if (match) start = match.index;
  }
  const before = text.slice(0, start).trimEnd();
  if (start < end && /[-−]$/.test(before)
      && (!before.slice(0, -1).trimEnd() || operationSuffix.test(before.slice(0, -1)))) {
    start = before.length - 1;
  }
  return start;
}

function displayNumber(value) {
  const magnitude = Math.abs(value);
  if (magnitude >= 1e12 || (magnitude !== 0 && magnitude < 1e-8)) {
    const [coefficient, exponent] = value.toExponential(11).split('e');
    return `${coefficient.replace(/\.?0+$/, '').replace('.', ',')}e${exponent}`;
  }
  return formatNumber.format(Object.is(value, -0) ? 0 : value);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { evaluateExpression, operandStart, displayNumber };
}

if (typeof document !== 'undefined') {
  const calculator = document.querySelector('#rechner');
  if (calculator) setupCalculator(calculator);
}

function setupCalculator(calculator) {
  const input = calculator.querySelector('#expression');
  const output = calculator.querySelector('#result');
  const notice = calculator.querySelector('#calc-notice');
  const copy = calculator.querySelector('#copy-result');
  const historyList = calculator.querySelector('#history-list');
  const emptyHistory = calculator.querySelector('#history-empty');
  const clearHistory = calculator.querySelector('#clear-history');
  const degreeMode = calculator.querySelector('#mode-degree');
  const radianMode = calculator.querySelector('#mode-radian');
  const second = calculator.querySelector('#toggle-second');
  const memoryIndicator = calculator.querySelector('#memory-value');
  let history = [];
  let memory = null;
  let answer = 0;
  let lastResult = null;
  let degrees = true;
  const touchInput = window.matchMedia('(pointer: coarse)');
  if (window.matchMedia('(max-width: 590px)').matches) calculator.querySelector('.science').open = false;

  function resetResult() {
    lastResult = null;
    output.textContent = '—';
    notice.textContent = '';
    input.removeAttribute('aria-invalid');
    copy.disabled = true;
  }

  function setInput(value, caret = value.length, focus = true) {
    if (value.length > MAX_EXPRESSION_LENGTH) {
      notice.textContent = 'Der Ausdruck darf höchstens 512 Zeichen lang sein.';
      return;
    }
    resetResult();
    input.value = value;
    if (focus && !touchInput.matches) input.focus({ preventScroll: true });
    input.setSelectionRange(caret, caret);
  }

  function insert(text, kind) {
    const { value, selectionStart, selectionEnd } = input;
    const atEnd = selectionStart === value.length && selectionEnd === value.length;
    if (lastResult !== null && atEnd) {
      const suffix = kind === 'operator' || kind === 'postfix';
      const base = lastResult < 0 && text === '^' ? `(${lastResult})` : String(lastResult);
      setInput(suffix ? base + text : text);
      return;
    }
    setInput(value.slice(0, selectionStart) + text + value.slice(selectionEnd), selectionStart + text.length);
  }

  function applyFunction(name) {
    const { value, selectionStart, selectionEnd } = input;
    if (lastResult !== null && selectionEnd === value.length && selectionStart === selectionEnd) {
      input.value = String(lastResult);
      input.setSelectionRange(input.value.length, input.value.length);
    }
    const selected = input.selectionStart !== input.selectionEnd;
    const end = selected ? input.selectionEnd : input.value.slice(0, input.selectionStart).trimEnd().length;
    const start = selected ? input.selectionStart : operandStart(input.value.slice(0, end));
    let operand = input.value.slice(start, end);
    const termBefore = input.value.slice(0, start);
    const after = input.value.slice(end);
    const twoArguments = ['root', 'ncr', 'npr'].includes(name);
    if (name === 'sign') {
      const signedValue = operand ? `-(${operand})` : '-';
      setInput(termBefore + signedValue + after, termBefore.length + signedValue.length);
    } else if (name === 'square' || name === 'cube') {
      if (!operand) operand = '0';
      const power = `(${operand})^${name === 'square' ? 2 : 3}`;
      setInput(termBefore + power + after, termBefore.length + power.length);
    } else {
      const opening = `${name}(${operand}${twoArguments && operand ? '; ' : ''}`;
      const closing = operand ? ')' : '';
      const caret = termBefore.length + opening.length + (twoArguments ? 0 : closing.length);
      setInput(termBefore + opening + closing + after, caret);
    }
  }

  function renderHistory() {
    emptyHistory.hidden = history.length > 0;
    clearHistory.disabled = history.length === 0;
    historyList.replaceChildren();
    history.forEach(item => {
      const li = document.createElement('li');
      const button = document.createElement('button');
      const expression = document.createElement('span');
      const result = document.createElement('strong');
      button.type = 'button';
      expression.textContent = item.expression;
      result.textContent = `= ${displayNumber(item.value)}`;
      button.append(expression, result);
      button.addEventListener('click', () => {
        updateMode(item.degrees);
        setInput(item.expression);
      });
      li.append(button);
      historyList.append(li);
    });
  }

  function calculate() {
    if (lastResult !== null) return;
    const expression = input.value.trim();
    try {
      const value = evaluateExpression(expression, { degrees, answer });
      const replay = normalizeExpression(expression).replace(/\bans\b/g, `(${answer})`);
      lastResult = value;
      answer = value;
      output.textContent = displayNumber(value);
      copy.disabled = false;
      notice.textContent = '';
      input.removeAttribute('aria-invalid');
      if (!history.length || history[0].expression !== replay || history[0].degrees !== degrees
          || history[0].value !== value) {
        history.unshift({ expression: replay, value, degrees });
        history = history.slice(0, 12);
        renderHistory();
      }
    } catch (error) {
      resetResult();
      input.setAttribute('aria-invalid', 'true');
      notice.textContent = error.message;
    }
  }

  function updateMode(useDegrees) {
    if (degrees !== useDegrees) resetResult();
    degrees = useDegrees;
    degreeMode.setAttribute('aria-pressed', String(degrees));
    radianMode.setAttribute('aria-pressed', String(!degrees));
  }

  function memoryAction(action) {
    if (action === 'MR') {
      insert(String(memory ?? 0));
      return;
    }
    if (action === 'MC') {
      memory = null;
    } else {
      try {
        const current = lastResult ?? evaluateExpression(input.value, { degrees, answer });
        const updated = action === 'MS' ? current : (memory ?? 0) + (action === 'M+' ? current : -current);
        if (!Number.isFinite(updated)) mathError('Der Speicherwert ist zu groß.');
        memory = updated;
      } catch (error) {
        notice.textContent = error.message;
        return;
      }
    }
    memoryIndicator.textContent = memory === null ? 'Speicher leer' : `Speicher ${displayNumber(memory)}`;
  }

  calculator.addEventListener('submit', event => {
    event.preventDefault();
    calculate();
  });
  input.addEventListener('input', resetResult);
  input.addEventListener('beforeinput', event => {
    if (lastResult === null || event.isComposing || !event.cancelable || !event.data
        || !['insertText', 'insertFromPaste'].includes(event.inputType)
        || input.selectionStart !== input.value.length || input.selectionEnd !== input.value.length) return;
    const operator = /^[+−\-×*÷/^]$/.test(event.data);
    const postfix = /^[!%²³]$/.test(event.data);
    event.preventDefault();
    insert(event.data, operator ? 'operator' : postfix ? 'postfix' : undefined);
  });
  input.addEventListener('keydown', event => {
    if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === '=') {
      event.preventDefault();
      calculate();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      setInput('');
    } else if (event.key === 'Enter') {
      event.preventDefault();
      calculate();
    }
  });

  calculator.querySelectorAll('[data-insert]').forEach(button => {
    button.addEventListener('click', () => insert(button.dataset.insert, button.dataset.kind));
  });
  calculator.querySelectorAll('[data-fn]').forEach(button => {
    button.addEventListener('click', () => {
      const name = second.getAttribute('aria-pressed') === 'true' && button.dataset.inverse
        ? button.dataset.inverse : button.dataset.fn;
      applyFunction(name);
    });
  });
  calculator.querySelector('#clear').addEventListener('click', () => setInput(''));
  calculator.querySelector('#backspace').addEventListener('click', () => {
    const { value, selectionStart, selectionEnd } = input;
    const start = selectionStart === selectionEnd ? Math.max(0, selectionStart - 1) : selectionStart;
    setInput(value.slice(0, start) + value.slice(selectionEnd), start);
  });
  calculator.querySelector('#random').addEventListener('click', () => insert(String(Math.random())));
  degreeMode.addEventListener('click', () => updateMode(true));
  radianMode.addEventListener('click', () => updateMode(false));
  second.addEventListener('click', () => {
    const active = second.getAttribute('aria-pressed') !== 'true';
    second.setAttribute('aria-pressed', String(active));
    calculator.querySelectorAll('[data-inverse]').forEach(button => {
      button.textContent = active ? button.dataset.inverse : button.dataset.fn;
    });
  });
  calculator.querySelectorAll('[data-memory]').forEach(button => {
    button.addEventListener('click', () => memoryAction(button.dataset.memory));
  });
  copy.addEventListener('click', async () => {
    if (lastResult === null) return;
    try {
      await navigator.clipboard.writeText(String(lastResult).replace('.', ','));
      notice.textContent = 'Ergebnis kopiert.';
    } catch {
      notice.textContent = 'Kopieren war nicht möglich. Du kannst das Ergebnis markieren und manuell kopieren.';
    }
  });
  clearHistory.addEventListener('click', () => {
    history = [];
    renderHistory();
    calculator.querySelector('#history-title').focus();
  });
  document.querySelectorAll('[data-example]').forEach(button => {
    button.addEventListener('click', () => {
      updateMode(button.dataset.angle !== 'rad');
      setInput(button.dataset.example);
      calculate();
      calculator.scrollIntoView({ block: 'start' });
    });
  });
}
