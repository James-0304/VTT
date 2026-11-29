import { describe, it, expect } from 'vitest';
import { evaluateDiceFormula } from '../src/lib/dice';
import { AppError } from '../src/lib/errors';

describe('Dice formula engine', () => {
  it('evaluates basic roll with deterministic rng', () => {
    const res = evaluateDiceFormula('1d20+5', () => 14);
    expect(res.formula).toBe('1d20+5');
    expect(res.results).toEqual([14]);
    expect(res.total).toBe(19);
  });

  it('supports shorthand d100 and subtraction', () => {
    const res = evaluateDiceFormula('d100-10', () => 42);
    expect(res.results).toEqual([42]);
    expect(res.total).toBe(32);
  });

  it('supports keep-highest (2d20kh1)', () => {
    const seq = [4, 18];
    let i = 0;
    const res = evaluateDiceFormula('2d20kh1+3', () => seq[i++]);
    expect(res.results).toEqual([4, 18]);
    expect(res.total).toBe(21);
  });

  it('supports drop-lowest (4d6dl1)', () => {
    const seq = [2, 6, 4, 5];
    let i = 0;
    const res = evaluateDiceFormula('4d6dl1', () => seq[i++]);
    expect(res.results).toEqual([2, 6, 4, 5]);
    expect(res.total).toBe(15);
  });

  it('supports exploding dice (!)', () => {
    const seq = [6, 6, 3, 2];
    let i = 0;
    const res = evaluateDiceFormula('2d6!', () => seq[i++]);
    expect(res.results).toEqual([6, 6, 3, 2]);
    expect(res.total).toBe(17);
  });

  it('rejects formulas exceeding limits or invalid syntax', () => {
    expect(() => evaluateDiceFormula('101d6')).toThrow(AppError);
    expect(() => evaluateDiceFormula('1d1')).toThrow(AppError);
    expect(() => evaluateDiceFormula('1d1001')).toThrow(AppError);
    expect(() => evaluateDiceFormula('process.exit(1)')).toThrow(AppError);
    expect(() => evaluateDiceFormula('1+1+1+1+1+1+1+1+1+1+1')).toThrow(AppError);
  });
});
