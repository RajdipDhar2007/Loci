import { DEG } from '../math/compile';
import { describe, it, expect } from 'vitest';
import { environment, parseGraphExpression } from '../math/engine';


describe('graph type detection', () => {
  it('detects explicit 2D function y = f(x)', () => {
    const p = parseGraphExpression('y = x^2');
    expect(p.kind).toBe('explicit2d');
    expect(p.plane).toBe('xy');
    expect(p.value?.({})(3)).toBeCloseTo(9);
  });

  it('detects explicit 2D function x = f(y)', () => {
    const p = parseGraphExpression('x = y^2');
    expect(p.kind).toBe('explicit2d');
    expect(p.explicitVar).toBe('x');
  });

  it('detects implicit 2D equation', () => {
    const p = parseGraphExpression('x^2 + y^2 = 25');
    expect(p.kind).toBe('implicit2d');
    expect(p.diff?.({})(3, 4)).toBeCloseTo(0);
  });

  it('stretches z = sin(x) along the missing axis', () => {
    const p = parseGraphExpression('z = sin(x)');
    expect(p.kind).toBe('explicit3d');
    expect(p.explicitVar).toBe('z');
    expect(p.value?.({})(0)).toBeCloseTo(0);
  });

  it('stretches x = z^2 along the missing axis', () => {
    const p = parseGraphExpression('x = z^2');
    expect(p.kind).toBe('explicit3d');
    expect(p.explicitVar).toBe('x');
  });

  it('stretches y = sin(z) along the missing axis', () => {
    const p = parseGraphExpression('y = sin(z)');
    expect(p.kind).toBe('explicit3d');
    expect(p.explicitVar).toBe('y');
  });

  it('stretches z = cos(y) along the missing axis', () => {
    const p = parseGraphExpression('z = cos(y)');
    expect(p.kind).toBe('explicit3d');
    expect(p.explicitVar).toBe('z');
  });

  it('detects implicit XZ-plane circle x^2 + z^2 = 25', () => {
    const p = parseGraphExpression('x^2 + z^2 = 25');
    expect(p.kind).toBe('implicit3d');
  });

  it('detects 3D surface y = x + z', () => {
    const p = parseGraphExpression('y = x + z');
    expect(p.kind).toBe('explicit3d');
    expect(p.explicitVar).toBe('y');
  });

  it('detects 3D surface z = x^2 + y^2', () => {
    const p = parseGraphExpression('z = x^2 + y^2');
    expect(p.kind).toBe('explicit3d');
    expect(p.explicitVar).toBe('z');
  });

  it('detects a constant plane x = 3 spanning y and z', () => {
    const p = parseGraphExpression('x = 3');
    expect(p.kind).toBe('explicit3d');
    expect(p.spatialVars).toEqual(['x', 'y', 'z']);
  });

  it('detects 2D inequality', () => {
    const p = parseGraphExpression('x < y^2');
    expect(p.kind).toBe('inequality2d');
    expect(p.op).toBe('<');
  });

  it('detects explicit 3D surface z = f(x,y)', () => {
    const p = parseGraphExpression('z = x^2 + y^2');
    expect(p.kind).toBe('explicit3d');
    expect(p.value?.({})(2, 1)).toBeCloseTo(5);
  });

  it('detects implicit 3D surface (sphere)', () => {
    const p = parseGraphExpression('x^2 + y^2 + z^2 = 25');
    expect(p.kind).toBe('implicit3d');
    expect(p.diff?.({})(0, 0, 5)).toBeCloseTo(0);
  });

  it('detects 3D inequality (volume)', () => {
    const p = parseGraphExpression('x^2 + y^2 + z^2 <= 25');
    expect(p.kind).toBe('inequality3d');
    expect(p.op).toBe('<=');
  });

  it('stretches an equation in x and z along y', () => {
    const p = parseGraphExpression('x^2 + z^2 = 25');
    expect(p.kind).toBe('implicit3d');
  });

  it('detects parameter definitions', () => {
    const p = parseGraphExpression('a = 5');
    expect(p.kind).toBe('parameter');
    expect(p.name).toBe('a');
    expect(p.paramValue).toBe(5);
  });

  it('detects 2D parametric curves', () => {
    const p = parseGraphExpression('(cos(t), sin(t))');
    expect(p.kind).toBe('parametric2d');
    expect(p.parts?.[0]({})(0, 0, 0, 0)).toBeCloseTo(1);
    expect(p.parts?.[1]({})(0, 0, 0, 0)).toBeCloseTo(0);
  });

  it('detects 3D parametric curves (helix)', () => {
    const p = parseGraphExpression('(cos(t), sin(t), t)');
    expect(p.kind).toBe('parametric3d');
  });

  it('handles bare implicit expression with no relation', () => {
    const p = parseGraphExpression('x^2 + y^2 - 9');
    expect(p.kind).toBe('implicit2d');
    expect(p.diff?.({})(3, 0)).toBeCloseTo(0);
  });

  it('gracefully reports invalid/malformed syntax', () => {
    const p = parseGraphExpression('y = x^^2 +');
    expect(p.kind).toBe('error');
    expect(p.error).toBeTruthy();
  });

  it('handles unknown identifiers as free parameters', () => {
    const p = parseGraphExpression('y = a*x^2 + b');
    expect(p.kind).toBe('explicit2d');
    expect(p.freeVars.sort()).toEqual(['a', 'b']);
  });

  it('works out a plain calculation', () => {
    const p = parseGraphExpression('5 + 3');
    expect(p.kind).toBe('value'); expect(p.value!({})()).toBe(8);
  });

  it('handles division by zero without throwing', () => {
    const p = parseGraphExpression('y = 1/x');
    expect(p.kind).toBe('explicit2d');
    const val = p.value?.({})(0);
    expect(Number.isFinite(val as number)).toBe(false);
  });

  it('handles invalid sqrt domain without throwing', () => {
    const p = parseGraphExpression('y = sqrt(x)');
    const val = p.value?.({})(-4);
    expect(Number.isFinite(val as number)).toBe(false);
  });

  it('parses trig, hyperbolic, and inverse function families', () => {
    for (const fn of ['sin', 'cos', 'tan', 'cot', 'sec', 'csc', 'sinh', 'cosh', 'tanh', 'asin', 'acos', 'atan']) {
      const p = parseGraphExpression(`y = ${fn}(x)`);
      expect(p.kind, `${fn} should parse`).toBe('explicit2d');
    }
  });

  it('supports pi and e constants', () => {
    const p = parseGraphExpression('y = pi*x + e');
    expect(p.value?.({})(0)).toBeCloseTo(Math.E);
  });

  it('supports empty input', () => {
    const p = parseGraphExpression('');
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

  it('reads restrictions', () => {
    const p = parseGraphExpression('z = x*y {x^2 + y^2 < 4} {0 < z < 1}'); expect(p.kind).toBe('explicit3d'); expect(p.cuts!.length).toBe(3); expect(p.cuts![0]({})(1, 1, 0)).toBeCloseTo(2); expect(p.cuts![0]({})(2, 2, 0)).toBeLessThan(0);
    expect(parseGraphExpression('z = x {x = 2}').kind).toBe('error'); expect(parseGraphExpression('z = x {x > 0').kind).toBe('error'); expect(parseGraphExpression('(u, v, u*v) {u + v > 0}').paramCuts!.length).toBe(1);
  });
  it('lets lines use each other', () => {
    const env = environment(['f(x, y) = x^2 + k*y', 'k = 3', 'b = 2k', 'g(t) = f(t, 1)']);
    expect(parseGraphExpression('z = f(x, y) + b', env).value!({ k: 3 })(2, 1)).toBeCloseTo(13); expect(parseGraphExpression('z = g(x)', env).value!({ k: 3 })(2)).toBeCloseTo(7); expect(parseGraphExpression('b = 2k', env).kind).toBe('define');
    expect(parseGraphExpression('f(x, y) = x^2 + k*y', env).kind).toBe('explicit3d'); expect(parseGraphExpression('z = p(x)', environment(['p(x) = p(x) + 1'])).kind).toBe('error'); expect(parseGraphExpression('z = f(x)', env).error).toMatch(/2 values/);
  });
  it('does calculus', () => {
    expect(parseGraphExpression('z = d/dx(x^3*y)').value!({})(2, 5)).toBeCloseTo(60, 6); expect(parseGraphExpression('z = int(t^2, t, 0, x)').value!({})(3, 0)).toBeCloseTo(9, 9); expect(parseGraphExpression('z = sum(n*x, n, 1, 4)').value!({})(2, 0)).toBe(20);
    expect(parseGraphExpression('z = d/dx(d/dx(x^3))').value!({})(2, 0)).toBeCloseTo(12, 4);
  });
  it('knows cylinder and ball coordinates', () => {
    const c = parseGraphExpression('r = 2 + z'); expect(c.polar).toBe('cyl'); expect(c.parts!.map((k) => k({})(0, 0, 0, 0, Math.PI / 2, 1))[1]).toBeCloseTo(3); expect(parseGraphExpression('rho = 2').polar).toBe('sph'); expect(parseGraphExpression('z = r^2').value!({})(3, 4)).toBeCloseTo(25); expect(parseGraphExpression('z = theta').value!({ [DEG]: 1 })(0, 1)).toBeCloseTo(90);
  });
  it('works in degrees', () => { expect(parseGraphExpression('sin(30)').value!({ [DEG]: 1 })()).toBeCloseTo(0.5); expect(parseGraphExpression('asin(1)').value!({ [DEG]: 1 })()).toBeCloseTo(90); });
  it('reads products without signs', () => { expect(parseGraphExpression('z = xsin(y)').value!({})(2, Math.PI / 2)).toBeCloseTo(2); expect(parseGraphExpression('z = ab*x').freeVars.sort()).toEqual(['a', 'b']); });
  it('knows shapes, lists and two-sided ranges', () => {
    expect(parseGraphExpression('sphere((1, 0, a), 2)').freeVars).toEqual(['a']); expect(parseGraphExpression('segment((0,0,0), (1,2,3))').shape).toBe('segment'); expect(parseGraphExpression('(0,0,0), (1,1,1)').corners!.length).toBe(2); expect(parseGraphExpression('triangle((0,0,0))').kind).toBe('error');
    const s = parseGraphExpression('1 < x^2 + y^2 + z^2 < 9'); expect(s.kind).toBe('inequality3d'); expect(s.diff!({})(2, 0, 0)).toBeLessThan(0); expect(s.diff!({})(0, 0, 0)).toBeGreaterThan(0); expect(s.diff!({})(4, 0, 0)).toBeGreaterThan(0);
  });
});
