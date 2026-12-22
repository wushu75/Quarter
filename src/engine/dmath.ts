/**
 * Trig built from + - * only. Math.sin and Math.cos may differ in the last bit
 * between Safari, Chrome and Firefox, which is enough to split a pinball run.
 */
const TWO_PI = 6.283185307179586;
const PI = 3.141592653589793;
const HALF_PI = 1.5707963267948966;

export function dsin(angle: number): number {
  let x = angle - Math.floor(angle / TWO_PI) * TWO_PI;
  if (x > PI) x -= TWO_PI;
  if (x > HALF_PI) x = PI - x;
  else if (x < -HALF_PI) x = -PI - x;
  const x2 = x * x;
  return (
    x *
    (1 -
      (x2 / 6) *
        (1 - (x2 / 20) * (1 - (x2 / 42) * (1 - (x2 / 72) * (1 - (x2 / 110) * (1 - x2 / 156))))))
  );
}

export function dcos(angle: number): number {
  return dsin(angle + HALF_PI);
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
