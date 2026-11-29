import { randomInt } from 'crypto';
import { Errors } from './errors';

export interface DiceTermResult {
  sign: 1 | -1;
  raw: string;
  rolls: number[];
  kept: number[];
  subtotal: number;
}

export interface DiceRollEvaluation {
  formula: string;
  results: number[];
  terms: DiceTermResult[];
  total: number;
}

const DICE_TERM_RE = /^(\d*)d(\d+)(?:(kh|kl|dh|dl)(\d+)|(!))?$/i;
const INT_TERM_RE = /^\d+$/;

export type RandomIntFn = (min: number, maxExclusive: number) => number;

/**
 * Parses and rolls a tabletop dice formula per API.md grammar:
 * roll := term (("+" | "-") term)*
 * term := dice | integer
 * dice := count "d" sides [modifier]
 * modifier := "kh" n | "kl" n | "dh" n | "dl" n | "!"
 * limits := count <= 100, sides in [2, 1000], total terms <= 10
 */
export function evaluateDiceFormula(
  rawFormula: string,
  rng: RandomIntFn = randomInt
): DiceRollEvaluation {
  const compact = rawFormula.replace(/\s+/g, '').toLowerCase();
  if (!compact || compact.length > 60) {
    throw Errors.validation('Invalid dice formula.', { formula: 'Enter a valid dice formula (e.g. 1d20+5).' });
  }

  // Tokenize into signed terms without eval
  const parts: Array<{ sign: 1 | -1; token: string }> = [];
  let idx = 0;
  while (idx < compact.length) {
    let sign: 1 | -1 = 1;
    if (compact[idx] === '+' || compact[idx] === '-') {
      if (idx === 0 && compact[idx] === '+') {
        throw Errors.validation('Invalid dice formula syntax.', { formula: 'Formula cannot start with +.' });
      }
      sign = compact[idx] === '-' ? -1 : 1;
      idx++;
      if (idx >= compact.length) {
        throw Errors.validation('Trailing operator in dice formula.', { formula: 'Complete the dice expression.' });
      }
    } else if (idx > 0) {
      throw Errors.validation('Missing operator between dice terms.', { formula: 'Separate terms with + or -.' });
    }

    let end = idx;
    while (end < compact.length && compact[end] !== '+' && compact[end] !== '-') {
      end++;
    }
    const token = compact.slice(idx, end);
    if (!token) {
      throw Errors.validation('Empty term in dice formula.', { formula: 'Remove consecutive operators.' });
    }
    parts.push({ sign, token });
    idx = end;
  }

  if (parts.length === 0 || parts.length > 10) {
    throw Errors.validation('Dice formula must contain 1 to 10 terms.', {
      formula: 'Use between 1 and 10 terms.',
    });
  }

  const terms: DiceTermResult[] = [];
  const flatResults: number[] = [];
  let total = 0;

  for (const part of parts) {
    if (INT_TERM_RE.test(part.token)) {
      const value = Number(part.token);
      if (!Number.isSafeInteger(value) || value > 100000) {
        throw Errors.validation('Modifier integer is out of range.', { formula: 'Use a smaller integer modifier.' });
      }
      const subtotal = part.sign * value;
      total += subtotal;
      terms.push({
        sign: part.sign,
        raw: part.token,
        rolls: [],
        kept: [],
        subtotal,
      });
      continue;
    }

    const match = DICE_TERM_RE.exec(part.token);
    if (!match) {
      throw Errors.validation(`Invalid dice term "${part.token}".`, {
        formula: 'Supported syntax: NdS with optional khN, klN, dhN, dlN, or !',
      });
    }

    const count = match[1] === '' ? 1 : Number(match[1]);
    const sides = Number(match[2]);
    const modType = match[3] ? match[3].toLowerCase() : match[5] ? '!' : null;
    const modCount = match[4] ? Number(match[4]) : 0;

    if (count < 1 || count > 100) {
      throw Errors.validation('Dice count must be between 1 and 100.', {
        formula: 'Dice count must be between 1 and 100.',
      });
    }
    if (sides < 2 || sides > 1000) {
      throw Errors.validation('Dice sides must be between 2 and 1000.', {
        formula: 'Dice sides must be between 2 and 1000.',
      });
    }
    if (modType && modType !== '!' && (modCount < 1 || modCount > count)) {
      throw Errors.validation('Keep/drop modifier count cannot exceed dice count.', {
        formula: 'Keep/drop count must be between 1 and the number of dice.',
      });
    }

    const rolls: number[] = [];
    for (let i = 0; i < count; i++) {
      let roll = rng(1, sides + 1);
      rolls.push(roll);
      if (modType === '!') {
        let explosions = 0;
        while (roll === sides && explosions < 20) {
          roll = rng(1, sides + 1);
          rolls.push(roll);
          explosions++;
        }
      }
    }

    let kept = [...rolls];
    if (modType === 'kh') {
      kept = [...rolls].sort((a, b) => b - a).slice(0, modCount);
    } else if (modType === 'kl') {
      kept = [...rolls].sort((a, b) => a - b).slice(0, modCount);
    } else if (modType === 'dh') {
      kept = [...rolls].sort((a, b) => b - a).slice(modCount);
    } else if (modType === 'dl') {
      kept = [...rolls].sort((a, b) => a - b).slice(modCount);
    }

    const sum = kept.reduce((acc, n) => acc + n, 0);
    const subtotal = part.sign * sum;
    total += subtotal;
    flatResults.push(...rolls);

    terms.push({
      sign: part.sign,
      raw: part.token,
      rolls,
      kept,
      subtotal,
    });
  }

  return {
    formula: compact,
    results: flatResults,
    terms,
    total,
  };
}
