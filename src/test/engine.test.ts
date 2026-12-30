import { describe, it, expect } from 'vitest';
import { parseGraphExpression } from '../math/engine';

const noParams = {};

describe('graph type detection', () => {
  it('detects explicit 2D function y = f(x)', () => {
    const p = parseGraphExpression('y = x^2', noParams);
    expect(p.kind).toBe('explicit2d');
    expect(p.plane).toBe('xy');
    expect(p.value?.({})(3)).toBeCloseTo(9);
  });

  it('detects explicit 2D function x = f(y)', () => {
    const p = parseGraphExpression('x = y^2', noParams);
    expect(p.kind).toBe('explicit2d');
    expect(p.explicitVar).toBe('x');
  });

  it('detects implicit 2D equation', () => {
    const p = parseGraphExpression('x^2 + y^2 = 25', noParams);
    expect(p.kind).toBe('implicit2d');
    expect(p.diff?.({})(3, 4)).toBeCloseTo(0);
  });

  it('detects explicit XZ-plane curve z = sin(x)', () => {
    const p = parseGraphExpression('z = sin(x)', noParams);
    expect(p.kind).toBe('explicit2d');
    expect(p.plane).toBe('xz');
    expect(p.explicitVar).toBe('z');
    expect(p.value?.({})(0)).toBeCloseTo(0);
  });

  it('detects explicit XZ-plane curve x = z^2', () => {
    const p = parseGraphExpression('x = z^2', noParams);
    expect(p.kind).toBe('explicit2d');
    expect(p.plane).toBe('xz');
    expect(p.explicitVar).toBe('x');
  });

  it('detects explicit YZ-plane curve y = sin(z)', () => {
    const p = parseGraphExpression('y = sin(z)', noParams);
    expect(p.kind).toBe('explicit2d');
    expect(p.plane).toBe('yz');
    expect(p.explicitVar).toBe('y');
  });

  it('detects explicit YZ-plane curve z = cos(y)', () => {
    const p = parseGraphExpression('z = cos(y)', noParams);
    expect(p.kind).toBe('explicit2d');
    expect(p.plane).toBe('yz');
    expect(p.explicitVar).toBe('z');
  });

  it('detects implicit XZ-plane circle x^2 + z^2 = 25', () => {
    const p = parseGraphExpression('x^2 + z^2 = 25', noParams);
    expect(p.kind).toBe('implicit2d');
    expect(p.plane).toBe('xz');
  });

  it('detects 3D surface y = x + z', () => {
    const p = parseGraphExpression('y = x + z', noParams);
    expect(p.kind).toBe('explicit3d');
    expect(p.explicitVar).toBe('y');
  });

  it('detects 3D surface z = x^2 + y^2', () => {
    const p = parseGraphExpression('z = x^2 + y^2', noParams);
    expect(p.kind).toBe('explicit3d');
    expect(p.explicitVar).toBe('z');
  });

  it('detects a constant plane x = 3 spanning y and z', () => {
    const p = parseGraphExpression('x = 3', noParams);
    expect(p.kind).toBe('explicit3d');
    expect(p.spatialVars).toEqual(['x', 'y', 'z']);
  });

  it('detects 2D inequality', () => {
    const p = parseGraphExpression('x < y^2', noParams);
    expect(p.kind).toBe('inequality2d');
    expect(p.op).toBe('<');
  });

  it('detects explicit 3D surface z = f(x,y)', () => {
    const p = parseGraphExpression('z = x^2 + y^2', noParams);
    expect(p.kind).toBe('explicit3d');
    expect(p.value?.({})(2, 1)).toBeCloseTo(5);
  });

  it('detects implicit 3D surface (sphere)', () => {
    const p = parseGraphExpression('x^2 + y^2 + z^2 = 25', noParams);
    expect(p.kind).toBe('implicit3d');
    expect(p.diff?.({})(0, 0, 5)).toBeCloseTo(0);
  });

  it('detects 3D inequality (volume)', () => {
    const p = parseGraphExpression('x^2 + y^2 + z^2 <= 25', noParams);
    expect(p.kind).toBe('inequality3d');
    expect(p.op).toBe('<=');
  });

  it('detects XZ-plane 2D equation', () => {
    const p = parseGraphExpression('x^2 + z^2 = 25', noParams);
    expect(p.kind).toBe('implicit2d');
    expect(p.plane).toBe('xz');
  });

  it('detects YZ-plane 2D equation', () => {
    const p = parseGraphExpression('y^2 + z^2 = 25', noParams);
    expect(p.plane).toBe('yz');
  });

  it('detects parameter definitions', () => {
    const p = parseGraphExpression('a = 5', noParams);
    expect(p.kind).toBe('parameter');
    expect(p.paramName).toBe('a');
    expect(p.paramValue).toBe(5);
  });

  it('detects 2D parametric curves', () => {
    const p = parseGraphExpression('(cos(t), sin(t))', noParams);
    expect(p.kind).toBe('parametric2d');
    expect(p.parts?.[0]({})(0, 0, 0, 0)).toBeCloseTo(1);
    expect(p.parts?.[1]({})(0, 0, 0, 0)).toBeCloseTo(0);
  });

  it('detects 3D parametric curves (helix)', () => {
    const p = parseGraphExpression('(cos(t), sin(t), t)', noParams);
    expect(p.kind).toBe('parametric3d');
  });

  it('handles bare implicit expression with no relation', () => {
    const p = parseGraphExpression('x^2 + y^2 - 9', noParams);
    expect(p.kind).toBe('implicit2d');
    expect(p.diff?.({})(3, 0)).toBeCloseTo(0);
  });

  it('gracefully reports invalid/malformed syntax', () => {
    const p = parseGraphExpression('y = x^^2 +', noParams);
    expect(p.kind).toBe('error');
    expect(p.error).toBeTruthy();
  });

  it('handles unknown identifiers as free parameters', () => {
    const p = parseGraphExpression('y = a*x^2 + b', noParams);
    expect(p.kind).toBe('explicit2d');
    expect(p.freeVars.sort()).toEqual(['a', 'b']);
  });

  it('returns empty for constant-only expression', () => {
    const p = parseGraphExpression('5 + 3', noParams);
    expect(p.kind).toBe('empty');
  });

  it('handles division by zero without throwing', () => {
    const p = parseGraphExpression('y = 1/x', noParams);
    expect(p.kind).toBe('explicit2d');
    const val = p.value?.({})(0);
    expect(Number.isFinite(val as number)).toBe(false);
  });

  it('handles invalid sqrt domain without throwing', () => {
    const p = parseGraphExpression('y = sqrt(x)', noParams);
    const val = p.value?.({})(-4);
    expect(Number.isFinite(val as number)).toBe(false);
  });

  it('parses trig, hyperbolic, and inverse function families', () => {
    for (const fn of ['sin', 'cos', 'tan', 'cot', 'sec', 'csc', 'sinh', 'cosh', 'tanh', 'asin', 'acos', 'atan']) {
      const p = parseGraphExpression(`y = ${fn}(x)`, noParams);
      expect(p.kind, `${fn} should parse`).toBe('explicit2d');
    }
  });

  it('supports pi and e constants', () => {
    const p = parseGraphExpression('y = pi*x + e', noParams);
    expect(p.value?.({})(0)).toBeCloseTo(Math.E);
  });

  it('supports empty input', () => {
    const p = parseGraphExpression('', noParams);
    expect(p.kind).toBe('empty');
  });

  it('log is base 10, ln is natural', () => {
    expect(parseGraphExpression('y = log(x)').value!({})(1000)).toBeCloseTo(3);
    expect(parseGraphExpression('y = ln(x)').value!({})(Math.E)).toBeCloseTo(1);
  });
  it('reads what people really type', () => {
    expect(parseGraphExpression('z = x² + y²').value!({})(2, 3)).toBeCloseTo(13);
    expect(parseGraphExpression('z = xy').value!({})(2, 3)).toBe(6);
    expect(parseGraphExpression('z = x(y + 1)').value!({})(2, 3)).toBe(8);
    expect(parseGraphExpression('z = 2x − 3y').value!({})(2, 3)).toBe(-5);
    expect(parseGraphExpression('z = |x| + |y|').value!({})(-2, -3)).toBe(5);
    expect(parseGraphExpression('f(x, y) = x - y').value!({})(5, 3)).toBe(2);
    expect(parseGraphExpression('z = x > 0 ? 1 : -1').value!({})(4, 0)).toBe(1);
    expect(parseGraphExpression('z = a*sin(x) + b').value!({ a: 2, b: 1 })(Math.PI / 2)).toBeCloseTo(3);
    expect(parseGraphExpression('z = sin(x + t)').freeVars).toEqual(['t']);
  });
  it('knows surfaces from two parameters, fields and points', () => {
    expect(parseGraphExpression('(cos(u)*sin(v), sin(u)*sin(v), cos(v))').kind).toBe('parametricSurface');
    expect(parseGraphExpression('(-y, x, 0)').kind).toBe('vectorField');
    expect(parseGraphExpression('(1, 2, 3)').kind).toBe('point');
  });
  it('never lets typed text run as code', () => {
    for (const bad of ['z = constructor(x)', 'z = x.constructor', 'z = "a"', 'z = import(x)', 'z = [1,2][1]', 'z = f(x)=x', 'z = M(3,4)', 'z = this', 'z = window', 'z = alert(1,2)', 'z = a["b"]', 'z = x; y']) {
      const p = parseGraphExpression(bad); if (p.kind === 'error') continue;
      expect(p.kind).toMatch(/explicit/); expect(typeof p.value!({})(1, 1)).toBe('number');
    }
  });
});
