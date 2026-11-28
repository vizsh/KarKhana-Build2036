/*
  Solar position (NOAA general solar position algorithm, simplified) and rooftop-PV finance.
  All finance inputs are user-editable assumptions; nothing here is a quote or a tariff order.
*/

const rad = Math.PI / 180;

/** Sun azimuth (deg from north, clockwise) and altitude (deg) for a UTC time at lat/lon. */
export function sunPosition(date: Date, lat: number, lon: number) {
  const start = Date.UTC(date.getUTCFullYear(), 0, 0);
  const doy = Math.floor((date.getTime() - start) / 86400000);
  const hour = date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600;
  const g = ((2 * Math.PI) / 365) * (doy - 1 + (hour - 12) / 24);
  const eqtime = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const tst = hour * 60 + eqtime + 4 * lon; // true solar time, minutes
  const ha = (tst / 4 - 180) * rad;
  const phi = lat * rad;
  const cosZen = Math.sin(phi) * Math.sin(decl) + Math.cos(phi) * Math.cos(decl) * Math.cos(ha);
  const zen = Math.acos(Math.max(-1, Math.min(1, cosZen)));
  const alt = 90 - zen / rad;
  let az = Math.acos(Math.max(-1, Math.min(1, (Math.sin(phi) * Math.cos(zen) - Math.sin(decl)) / (Math.cos(phi) * Math.sin(zen))))) / rad;
  az = ha > 0 ? (az + 180) % 360 : (540 - az) % 360;
  return { azimuth: az, altitude: alt, declination: decl / rad };
}

/** IST (UTC+5:30) wall clock to a UTC Date. */
export function istToUtc(year: number, dayOfYear: number, minutesIST: number) {
  const d = new Date(Date.UTC(year, 0, 1));
  d.setUTCDate(dayOfYear);
  d.setUTCMinutes(minutesIST - 330);
  return d;
}

/** Row pitch that avoids shading between tilted rows at the winter-solstice noon sun minus a margin. */
export function rowPitch(panelSlope: number, tiltDeg: number, lat: number, marginDeg = 12) {
  const noonAlt = 90 - lat - 23.44 - marginDeg; // conservative design altitude
  const alt = Math.max(10, noonAlt) * rad;
  const depth = panelSlope * Math.cos(tiltDeg * rad);
  const rise = panelSlope * Math.sin(tiltDeg * rad);
  return depth + rise / Math.tan(alt);
}

export type FinanceInputs = {
  kWp: number;
  annualKWh: number; // year-1 generation
  costPerKWp: number; // ₹
  tariff: number; // ₹/kWh avoided
  exportRate: number; // ₹/kWh for exported energy
  selfUse: number; // 0..1
  degradation: number; // per year, e.g. 0.005
  omPct: number; // of capex per year
  escalation: number; // tariff escalation per year
  loanShare: number; // 0..1 of capex financed
  interest: number; // annual
  tenure: number; // years
  discount: number; // annual discount rate for NPV
  years: number;
};

export function finance(i: FinanceInputs) {
  const capex = i.kWp * i.costPerKWp;
  const loan = capex * i.loanShare;
  const equity = capex - loan;
  const r = i.interest / 12;
  const n = i.tenure * 12;
  const emi = loan > 0 ? (r > 0 ? (loan * r) / (1 - Math.pow(1 + r, -n)) : loan / n) : 0;
  const rows: { year: number; kWh: number; savings: number; om: number; debt: number; net: number; cumulative: number }[] = [];
  let cum = -equity;
  let npv = -equity;
  let payback: number | null = null;
  for (let y = 1; y <= i.years; y++) {
    const kWh = i.annualKWh * Math.pow(1 - i.degradation, y - 1);
    const t = i.tariff * Math.pow(1 + i.escalation, y - 1);
    const ex = i.exportRate * Math.pow(1 + i.escalation, y - 1);
    const savings = kWh * i.selfUse * t + kWh * (1 - i.selfUse) * ex;
    const om = capex * i.omPct;
    const debt = y <= i.tenure ? emi * 12 : 0;
    const net = savings - om - debt;
    const prev = cum;
    cum += net;
    npv += net / Math.pow(1 + i.discount, y);
    if (payback === null && cum >= 0 && prev < 0) payback = y - 1 + -prev / net;
    rows.push({ year: y, kWh, savings, om, debt, net, cumulative: cum });
  }
  return { capex, equity, loan, emi, rows, npv, payback, year1Savings: rows[0]?.savings ?? 0 };
}
