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
 * @param {number} x
 * @param {number} y
 * @returns {number}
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
 * Mathematical modulo: q = x - floor(x/y)*y.
 * Always returns a non-negative result when y > 0.
 * @param {number} x
 * @param {number} y  must not be 0
 * @returns {number}
 */
export function modulo(x, y) {
  return x - Math.floor(x / y) * y;
}

/**
 * Normalise an angle to the interval [0, 2π).
 * @param {number} ang  angle in radians (assumed positive)
 * @returns {number}
 */
export function normalizeAngle(ang) {
  return modulo(ang, TWO_PI);
}

/**
 * Like Math.atan2 but returns a value in [0, 2π) instead of (-π, π].
 * @param {number} y
 * @param {number} x
 * @returns {number}
 */
export function atan2pos(y, x) {
  const t = Math.atan2(y, x);
  return t < 0 ? t + TWO_PI : t;
}

/**
 * Truncate toward zero (Java's Math.signum(x)*Math.floor(Math.abs(x))).
 * @param {number} x
 * @returns {number}
 */
export function fix(x) {
  return Math.sign(x) * Math.floor(Math.abs(x));
}

// ─── Date / Time ───────────────────────────────────────────────────────────

/**
 * Gregorian calendar date → Julian date.
 * Ported exactly from FlowerUtils.julian().
 * @param {number} y     year
 * @param {number} m     month (1–12)
 * @param {number} day   day of month
 * @param {number} hour  decimal hours (0–24)
 * @returns {number} Julian date
 */
export function julian(y, m, day, hour) {
  let b = 0, c = 0;

  if (m <= 2) {
    y = y - 1.0;
    m = m + 12.0;
  }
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
    throw new Error('Invalid calendar date in the Julian/Gregorian changeover period.');
  }

  const jd = fix(365.25 * y + c) + fix(30.6001 * (m + 1));
  return jd + day + b + 1720994.5 + hour / 24.0;
}

/**
 * Convert a JavaScript Date object to a Julian date.
 * @param {Date} date
 * @returns {number} Julian date
 */
export function dateToJulian(date) {
  const d = new Date(date.getTime());
  const year  = d.getUTCFullYear();
  const month = d.getUTCMonth() + 1; // 1-based
  const day   = d.getUTCDate();
  const hour  = d.getUTCHours() + d.getUTCMinutes() / 60.0 + d.getUTCSeconds() / 3600.0;
  return julian(year, month, day, hour);
}

/**
 * Compute Greenwich Apparent Sidereal Time (GAST) in radians.
 * Ported exactly from FlowerUtils.gast(double jdate).
 * Full IAU nutation model (short form).
 * @param {number|Date} jdOrDate  Julian date (number) or JavaScript Date
 * @returns {number} GAST in [0, 2π)
 */
export function gast(jdOrDate) {
  const jdate = (jdOrDate instanceof Date) ? dateToJulian(jdOrDate) : jdOrDate;

  const twopi = TWO_PI;
  const dtr   = Math.PI / 180.0;
  const atr   = dtr / 3600.0;

  const t  = (jdate - 2451545.0) / 36525.0;
  const t2 = t * t;
  const t3 = t * t2;

  // Fundamental arguments
  const l     = modulo(dtr * (280.4665  +  36000.7698  * t), twopi);
  const lp    = modulo(dtr * (218.3165  + 481267.8813  * t), twopi);
  const lraan = modulo(dtr * (125.04452 -   1934.136261 * t), twopi);

  // Nutation in longitude and obliquity
  const dpsi = atr * (-17.2 * Math.sin(lraan) - 1.32 * Math.sin(2.0 * l)
                      - 0.23 * Math.sin(2.0 * lp) + 0.21 * Math.sin(2.0 * lraan));
  const deps = atr * (9.2  * Math.cos(lraan) + 0.57 * Math.cos(2.0 * l)
                      + 0.1  * Math.cos(2.0 * lp) - 0.09 * Math.cos(2.0 * lraan));

  // Mean obliquity of the ecliptic
  const eps0 = modulo(
    dtr * (23.0 + 26.0 / 60.0 + 21.448 / 3600.0)
    + atr * (-46.815 * t - 0.00059 * t2 + 0.001813 * t3),
    twopi
  );
  const obliq = eps0 + deps;

  // Greenwich mean sidereal time
  const gstm = modulo(
    dtr * (280.46061837 + 360.98564736629 * (jdate - 2451545.0)
           + 0.000387933 * t2 - t3 / 38710000.0),
    twopi
  );

  return modulo(gstm + dpsi * Math.cos(obliq), twopi);
}

// ─── Flower Constellation Analysis ────────────────────────────────────────

/**
 * Analyse a Flower Constellation parameter set for secondary paths and simplifications.
 * Ported exactly from FlowerUtils.findSecondaryPath().
 * @param {number} np  Number of petals
 * @param {number} nd  Number of sidereal days
 * @param {number} fn  Phase numerator
 * @param {number} fd  Phase denominator
 * @param {number} fh  Phasing step
 * @returns {{ np:number, nd:number, fn:number, fd:number,
 *             nspo:number, nSatMax:number,
 *             isSecondaryPath:boolean,
 *             primaryParametersSimplified:boolean,
 *             phaseParametersSimplified:boolean }}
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

// ─── Formatters ────────────────────────────────────────────────────────────

let _numberFormat = null;
/**
 * Returns a shared Intl.NumberFormat: max 3 fraction digits, no digit grouping.
 * @returns {Intl.NumberFormat}
 */
export function getNumberFormat() {
  if (!_numberFormat) {
    _numberFormat = new Intl.NumberFormat('en-US', {
      maximumFractionDigits: 3,
      useGrouping: false,
    });
  }
  return _numberFormat;
}

let _dateFormat = null;
/**
 * Returns a shared Intl.DateTimeFormat in UTC, matching Java's
 * "yyyy MMM dd HH:mm:ss z" pattern.
 * @returns {Intl.DateTimeFormat}
 */
export function getDateFormat() {
  if (!_dateFormat) {
    _dateFormat = new Intl.DateTimeFormat('en-US', {
      timeZone: 'UTC',
      year:   'numeric',
      month:  'short',
      day:    '2-digit',
      hour:   '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
  }
  return _dateFormat;
}
