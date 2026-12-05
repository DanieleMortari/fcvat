/**
 * AstroConstants.js
 * Physical constants and pure astrodynamics utility functions.
 * Ported from AstroConstants.java and FlowerUtils.java.
 * No DOM, no Three.js dependencies.
 */

// ─── Physical Constants ────────────────────────────────────────────────────

/** Earth gravitational parameter [km³/s²] */
export const MU_EARTH = 398600.4415;

/** Sidereal day [s] — 23h 56m 4.09s */
export const TS = 23 * 3600 + 56 * 60 + 4.09;

/** J2 zonal harmonic coefficient (dimensionless) */
export const J2 = 1.0826269e-3;

/** Earth equatorial radius [km] */
export const RE = 6378.1363;

/** Minimum perigee altitude [km] */
export const HPMIN = 200.0;

/** 2π */
export const TWO_PI = Math.PI * 2;

// ─── Math Utilities ────────────────────────────────────────────────────────

/**
 * Greatest common divisor of two positive integers (Euclid's algorithm).
 */
export function gcd(x, y) {
  x = Math.abs(Math.round(x));
  y = Math.abs(Math.round(y));
  while (x !== y) {
    if (x < y) y = y - x;
    else x = x - y;
  }
  return x;
}

/**
 * Mathematical modulo: always returns non-negative result when y > 0.
 */
export function modulo(x, y) {
  return x - Math.floor(x / y) * y;
}

/**
 * Normalise an angle to [0, 2π).
 */
export function normalizeAngle(ang) {
  return modulo(ang, TWO_PI);
}

/**
 * atan2 returning a value in [0, 2π).
 */
export function atan2pos(y, x) {
  const t = Math.atan2(y, x);
  return t < 0 ? t + TWO_PI : t;
}

/**
 * Truncate toward zero.
 */
export function fix(x) {
  return Math.sign(x) * Math.floor(Math.abs(x));
}

// ─── Date / Time ───────────────────────────────────────────────────────────

/**
 * Gregorian calendar date → Julian date.
 * Ported exactly from FlowerUtils.julian().
 */
export function julian(y, m, day, hour) {
  let b = 0, c = 0;

  if (m <= 2) { y = y - 1.0; m = m + 12.0; }
  if (y < 0) c = -0.75;

  let a;
  if (y < 1582.0) {
    // Julian calendar — no correction
  } else if (y > 1582.0) {
    a = fix(y / 100.0);
    b = 2 - a + Math.floor(a / 4.0);
  } else if (m < 10.0) {
    // still Julian calendar
  } else if (m > 10.0) {
    a = fix(y / 100.0);
    b = 2 - a + Math.floor(a / 4.0);
  } else if (day <= 4.0) {
    // still Julian calendar
  } else if (day > 14.0) {
    a = fix(y / 100.0);
    b = 2 - a + Math.floor(a / 4.0);
  } else {
    throw new Error('Invalid calendar date in Julian/Gregorian changeover period.');
  }

  const jd = fix(365.25 * y + c) + fix(30.6001 * (m + 1));
  return jd + day + b + 1720994.5 + hour / 24.0;
}

/**
 * Convert a JavaScript Date to a Julian date.
 */
export function dateToJulian(date) {
  const d = new Date(date.getTime());
  return julian(
    d.getUTCFullYear(),
    d.getUTCMonth() + 1,
    d.getUTCDate(),
    d.getUTCHours() + d.getUTCMinutes() / 60.0 + d.getUTCSeconds() / 3600.0
  );
}

/**
 * Compute Greenwich Apparent Sidereal Time (GAST) in radians.
 * Ported exactly from FlowerUtils.gast(double jdate).
 */
export function gast(jdOrDate) {
  const jdate = (jdOrDate instanceof Date) ? dateToJulian(jdOrDate) : jdOrDate;

  const twopi = TWO_PI;
  const dtr   = Math.PI / 180.0;
  const atr   = dtr / 3600.0;

  const t  = (jdate - 2451545.0) / 36525.0;
  const t2 = t * t;
  const t3 = t * t2;

  const l     = modulo(dtr * (280.4665  +  36000.7698   * t), twopi);
  const lp    = modulo(dtr * (218.3165  + 481267.8813   * t), twopi);
  const lraan = modulo(dtr * (125.04452 -   1934.136261 * t), twopi);

  const dpsi = atr * (-17.2 * Math.sin(lraan) - 1.32 * Math.sin(2.0 * l)
                      - 0.23 * Math.sin(2.0 * lp) + 0.21 * Math.sin(2.0 * lraan));
  const deps = atr * (9.2  * Math.cos(lraan) + 0.57 * Math.cos(2.0 * l)
                      + 0.1  * Math.cos(2.0 * lp) - 0.09 * Math.cos(2.0 * lraan));

  const eps0 = modulo(
    dtr * (23.0 + 26.0 / 60.0 + 21.448 / 3600.0)
    + atr * (-46.815 * t - 0.00059 * t2 + 0.001813 * t3),
    twopi
  );
  const obliq = eps0 + deps;

  const gstm = modulo(
    dtr * (280.46061837 + 360.98564736629 * (jdate - 2451545.0)
           + 0.000387933 * t2 - t3 / 38710000.0),
    twopi
  );

  return modulo(gstm + dpsi * Math.cos(obliq), twopi);
}

// ─── Flower Constellation Analysis ────────────────────────────────────────

/**
 * Analyse a Flower Constellation parameter set for secondary paths.
 * Ported exactly from FlowerUtils.findSecondaryPath().
 */
export function findSecondaryPath(np, nd, fn, fd, fh) {
  const result = { np, nd, fn, fd,
                   nspo: nd, nSatMax: 0,
                   isSecondaryPath: false,
                   primaryParametersSimplified: false,
                   phaseParametersSimplified: false };

  let g = gcd(np, nd);
  if (g > 1) {
    result.np = Math.round(np / g);
    result.nd = Math.round(nd / g);
    result.primaryParametersSimplified = true;
  }

  g = gcd(fn, fd);
  if (g > 1) {
    result.fn = Math.round(fn / g);
    result.fd = Math.round(fd / g);
    result.phaseParametersSimplified = true;
  }

  g = gcd(result.fn * result.np + fh * result.fd, result.nd * result.fd);
  if (g > 1) {
    const rd = Math.round((result.nd * result.fd) / g);
    result.nspo = Math.round(rd / gcd(result.fd, rd));
  } else {
    result.nspo = result.nd;
  }

  result.isSecondaryPath = result.nspo < result.nd;
  result.nSatMax = result.fd * result.nspo;
  return result;
}
