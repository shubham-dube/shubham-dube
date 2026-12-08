import * as THREE from 'three';

/**
 * Screens for the experience timeline: one recognisable view of what I built
 * at each job. They are illustrations of the products, drawn with labels and
 * bars rather than invented figures.
 */

const SANS = 'Geist, "Helvetica Neue", Arial, sans-serif';
const MONO = '"Geist Mono", ui-monospace, Menlo, monospace';
const SERIF = '"Instrument Serif", Georgia, serif';
const CYAN = '#7fe6ff';
const GREEN = '#6ee7a8';
const INK = '#eef1f4';
const MUTE = '#8b94a1';
const CARD = '#0f151c';

type Ctx = CanvasRenderingContext2D;

function make(w: number, h: number, draw: (x: Ctx, W: number, H: number, u: number) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d')!;
  const g = x.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#0b1016');
  g.addColorStop(1, '#06080b');
  x.fillStyle = g;
  x.fillRect(0, 0, w, h);
  x.textBaseline = 'alphabetic';
  draw(x, w, h, Math.min(w, h) / 100);
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 8;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function rr(x: Ctx, X: number, Y: number, W: number, H: number, R: number, fill?: string) {
  x.beginPath();
  x.roundRect(X, Y, W, H, R);
  if (fill) {
    x.fillStyle = fill;
    x.fill();
  }
}

function text(x: Ctx, t: string, X: number, Y: number, size: number, color = INK, weight = 500, font = SANS) {
  x.fillStyle = color;
  x.font = `${weight} ${size}px ${font}`;
  x.fillText(t, X, Y);
}

function appBar(x: Ctx, W: number, u: number, title: string, sub: string) {
  text(x, '9:41', u * 7, u * 7, u * 3.4, INK, 600);
  rr(x, W / 2 - u * 13, u * 2.6, u * 26, u * 7.6, u * 3.8, '#000');
  text(x, title, u * 7, u * 22, u * 7, INK, 400, SERIF);
  text(x, sub, u * 7.3, u * 28, u * 3, MUTE);
}

const PHONE = [720, 1479] as const;

/** Ridobiko: KYC checks against government portals. */
export function kycScreen() {
  return make(...PHONE, (x, W, _H, u) => {
    appBar(x, W, u, 'Verify rider', 'KYC · checked against official portals');
    const docs = ['Aadhaar', 'PAN', 'Driving licence', 'GSTIN'];
    docs.forEach((d, i) => {
      const y = u * 40 + i * u * 26;
      rr(x, u * 6, y, u * 88, u * 21, u * 3, CARD);
      // a document thumbnail
      rr(x, u * 10, y + u * 4, u * 18, u * 13, u * 1.5, '#1a2430');
      x.fillStyle = '#2c3a48';
      x.fillRect(u * 12, y + u * 6, u * 6, u * 6);
      x.fillRect(u * 19.5, y + u * 7, u * 7, u * 1.2);
      x.fillRect(u * 19.5, y + u * 10, u * 5, u * 1.2);
      text(x, d, u * 32, y + u * 9.5, u * 4.2, INK, 600);
      text(x, i === 3 ? 'Session-checked scrape' : 'Number and name matched', u * 32, y + u * 15, u * 2.8, MUTE);
      x.fillStyle = 'rgba(110,231,168,.14)';
      x.beginPath();
      x.arc(u * 86, y + u * 10.5, u * 4, 0, Math.PI * 2);
      x.fill();
      x.strokeStyle = GREEN;
      x.lineWidth = u * 0.9;
      x.beginPath();
      x.moveTo(u * 84, y + u * 10.6);
      x.lineTo(u * 85.6, y + u * 12.2);
      x.lineTo(u * 88.4, y + u * 8.8);
      x.stroke();
    });
    rr(x, u * 6, u * 168, u * 88, u * 13, u * 6.5, GREEN);
    x.textAlign = 'center';
    text(x, 'Rider verified', W / 2, u * 176.4, u * 4.4, '#04140c', 600);
    x.textAlign = 'left';
  });
}

/** Kartavya · Ophiz: payroll with PF and ESIC. */
export function payrollScreen() {
  return make(...PHONE, (x, W, _H, u) => {
    appBar(x, W, u, 'Payslip', 'Ophiz Payroll · monthly run');
    rr(x, u * 6, u * 36, u * 88, u * 30, u * 3, CARD);
    text(x, 'NET PAY', u * 11, u * 45, u * 2.6, MUTE, 500, MONO);
    text(x, '₹ ••,•••', u * 11, u * 57, u * 9, INK, 400, SERIF);
    text(x, 'Paid', u * 75, u * 45, u * 3, GREEN, 600);
    const rows = ['Basic', 'HRA', 'Allowances', 'PF', 'ESIC', 'Professional tax'];
    rows.forEach((r, i) => {
      const y = u * 76 + i * u * 11;
      text(x, r, u * 8, y + u * 4, u * 3.4, i > 2 ? MUTE : INK);
      x.fillStyle = i > 2 ? 'rgba(255,179,71,.6)' : 'rgba(127,230,255,.65)';
      x.fillRect(u * 50, y + u * 1.2, u * (40 - i * 4.5), u * 3);
      x.fillStyle = 'rgba(220,230,240,.06)';
      x.fillRect(u * 8, y + u * 7, u * 84, u * 0.3);
    });
    rr(x, u * 6, u * 168, u * 88, u * 13, u * 6.5, CYAN);
    x.textAlign = 'center';
    text(x, 'Download payslip', W / 2, u * 176.4, u * 4.4, '#04141a', 600);
    x.textAlign = 'left';
  });
}

/** Kartavya · Debtorz: local-first chat about money owed. */
export function chatScreen() {
  return make(...PHONE, (x, W, _H, u) => {
    appBar(x, W, u, 'Debtorz', 'Ledger and chat, offline first');
    const msgs: [boolean, string][] = [
      [false, 'Sent the first half today'],
      [true, 'Got it, marked as part paid'],
      [false, 'Rest by the 15th?'],
      [true, 'Reminder set for the 15th'],
      [false, 'Thanks!'],
    ];
    let y = u * 40;
    msgs.forEach(([me, m]) => {
      x.font = `500 ${u * 3.4}px ${SANS}`;
      const w = x.measureText(m).width + u * 8;
      const X = me ? W - u * 6 - w : u * 6;
      rr(x, X, y, w, u * 10, u * 4, me ? '#1d5566' : CARD);
      text(x, m, X + u * 4, y + u * 6.4, u * 3.4, INK);
      if (me) text(x, '✓✓', X + w - u * 7, y + u * 13.5, u * 2.4, CYAN);
      y += u * 17;
    });
    rr(x, u * 6, u * 170, u * 72, u * 11, u * 5.5, CARD);
    text(x, 'Message', u * 11, u * 177, u * 3.4, MUTE);
    x.fillStyle = CYAN;
    x.beginPath();
    x.arc(u * 88, u * 175.5, u * 5.5, 0, Math.PI * 2);
    x.fill();
  });
}

/** Kartavya · Assetcop: every machine with its history. */
export function assetsScreen() {
  return make(...PHONE, (x, W, _H, u) => {
    appBar(x, W, u, 'Assets', 'Assetcop · service history');
    const items: [string, string, string][] = [
      ['Split AC · Floor 2', 'Service due', '#ffb347'],
      ['Delivery van', 'Insurance active', GREEN],
      ['Generator', 'Last serviced', GREEN],
      ['Lift · Block A', 'Inspection due', '#ffb347'],
      ['Laptop pool', 'Assigned', CYAN],
    ];
    items.forEach(([n, st, c], i) => {
      const y = u * 38 + i * u * 22;
      rr(x, u * 6, y, u * 88, u * 18, u * 3, CARD);
      rr(x, u * 10, y + u * 3.5, u * 11, u * 11, u * 2.5, '#18222d');
      x.strokeStyle = c;
      x.lineWidth = u * 0.7;
      x.strokeRect(u * 13, y + u * 6.5, u * 5, u * 5);
      text(x, n, u * 25, y + u * 8, u * 3.8, INK, 600);
      x.fillStyle = c;
      x.beginPath();
      x.arc(u * 26, y + u * 12.6, u * 0.9, 0, Math.PI * 2);
      x.fill();
      text(x, st, u * 28.5, y + u * 13.6, u * 2.9, MUTE);
    });
  });
}

/** COPIOUS · Tripple Double: live scoring you can speak. Landscape. */
export function scoringScreen() {
  return make(1400, 960, (x, W, H, u) => {
    // court
    rr(x, u * 6, u * 6, W - u * 12, H - u * 46, u * 3, '#13202b');
    x.strokeStyle = 'rgba(255,255,255,.18)';
    x.lineWidth = u * 0.5;
    const cx = W / 2, cy = u * 6 + (H - u * 46) / 2;
    x.beginPath();
    x.moveTo(cx, u * 6);
    x.lineTo(cx, H - u * 40);
    x.stroke();
    x.beginPath();
    x.arc(cx, cy, u * 12, 0, Math.PI * 2);
    x.stroke();
    // score
    x.textAlign = 'center';
    text(x, 'HOME', W * 0.3, u * 22, u * 4, MUTE, 500, MONO);
    text(x, 'AWAY', W * 0.7, u * 22, u * 4, MUTE, 500, MONO);
    text(x, '58', W * 0.3, u * 46, u * 22, INK, 400, SERIF);
    text(x, '54', W * 0.7, u * 46, u * 22, INK, 400, SERIF);
    text(x, 'Q3 · 04:12', cx, u * 56, u * 4.4, CYAN, 500, MONO);
    x.textAlign = 'left';
    // voice bar
    rr(x, u * 6, H - u * 34, W - u * 12, u * 26, u * 4, CARD);
    x.fillStyle = 'rgba(127,230,255,.15)';
    x.beginPath();
    x.arc(u * 20, H - u * 21, u * 8, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = CYAN;
    rr(x, u * 18, H - u * 27, u * 4, u * 8, u * 2, CYAN);
    x.fillRect(u * 19.4, H - u * 18, u * 1.2, u * 3);
    text(x, '“Three pointer, number twenty-three.”', u * 34, H - u * 23, u * 5.4, INK, 400, SERIF);
    text(x, 'Heard on device · scored +3 HOME', u * 34, H - u * 14, u * 3.4, GREEN, 500, MONO);
    // waveform
    for (let i = 0; i < 40; i++) {
      const hh = u * (1.5 + Math.abs(Math.sin(i * 1.7)) * 6);
      x.fillStyle = 'rgba(127,230,255,.5)';
      x.fillRect(W - u * 70 + i * u * 1.5, H - u * 21 - hh / 2, u * 0.7, hh);
    }
  });
}

/** CrediTouch: the receivables dashboard. Landscape, for the laptop. */
export function dashboardScreen() {
  return make(1600, 1000, (x, W, H, u) => {
    // sidebar
    x.fillStyle = '#0a0f14';
    x.fillRect(0, 0, u * 34, H);
    text(x, 'CrediTouch', u * 5, u * 10, u * 5.2, INK, 400, SERIF);
    ['Overview', 'Debtors', 'Invoices', 'Promises', 'Reminders', 'Imports'].forEach((n, i) => {
      if (i === 0) rr(x, u * 3, u * 17 + i * u * 9, u * 28, u * 7, u * 2, '#13202b');
      text(x, n, u * 6, u * 22 + i * u * 9, u * 3.4, i === 0 ? INK : MUTE);
    });
    const X0 = u * 40;
    text(x, 'Receivables', X0, u * 12, u * 6.4, INK, 400, SERIF);
    text(x, 'Ageing buckets and reminders across every channel', X0, u * 18, u * 3, MUTE);
    // ageing chart
    rr(x, X0, u * 24, u * 70, u * 38, u * 3, CARD);
    const buckets = ['0–30', '31–60', '61–90', '90+'];
    buckets.forEach((b, i) => {
      const hh = u * [22, 15, 9, 6][i];
      x.fillStyle = ['#7fe6ff', '#6ec8ff', '#ffb347', '#ff7a6b'][i];
      x.fillRect(X0 + u * 8 + i * u * 16, u * 54 - hh, u * 9, hh);
      text(x, b, X0 + u * 8 + i * u * 16, u * 59, u * 2.6, MUTE, 500, MONO);
    });
    // channels
    rr(x, X0 + u * 74, u * 24, u * 46, u * 38, u * 3, CARD);
    text(x, 'REMINDERS', X0 + u * 79, u * 32, u * 2.6, MUTE, 500, MONO);
    ['Email', 'WhatsApp', 'SMS', 'Call'].forEach((c, i) => {
      text(x, c, X0 + u * 79, u * 40 + i * u * 6, u * 3.2, INK);
      x.fillStyle = 'rgba(127,230,255,.6)';
      x.fillRect(X0 + u * 98, u * 38 + i * u * 6, u * (18 - i * 3.5), u * 2);
    });
    // table
    rr(x, X0, u * 66, u * 120, u * 30, u * 3, CARD);
    ['Debtor', 'Due', 'Promise', 'Next reminder'].forEach((h, i) => text(x, h.toUpperCase(), X0 + u * 4 + i * u * 30, u * 73, u * 2.4, MUTE, 500, MONO));
    for (let r = 0; r < 3; r++)
      for (let k = 0; k < 4; k++) {
        x.fillStyle = k === 3 ? 'rgba(127,230,255,.45)' : 'rgba(220,230,240,.18)';
        x.fillRect(X0 + u * 4 + k * u * 30, u * 79 + r * u * 6, u * (14 + ((r + k) % 3) * 4), u * 2);
      }
  });
}

/** The timeline strip under the devices: the dates of each job. */
export function railStrip(labels: { x: number; title: string; sub: string }[], x0: number, x1: number, aspect: number) {
  const W = 4096, H = Math.round(W / aspect);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d')!;
  x.fillStyle = '#0c1117';
  x.fillRect(0, 0, W, H);
  x.strokeStyle = 'rgba(127,230,255,.5)';
  x.lineWidth = 3;
  x.beginPath();
  x.moveTo(0, 22);
  x.lineTo(W, 22);
  x.stroke();
  for (let i = 0; i <= 80; i++) {
    x.fillStyle = 'rgba(127,230,255,.3)';
    x.fillRect((i / 80) * W, 22, 2, i % 10 === 0 ? 18 : 9);
  }
  const px = (v: number) => ((v - x0) / (x1 - x0)) * W;
  for (const l of labels) {
    x.fillStyle = CYAN;
    x.beginPath();
    x.arc(px(l.x), 22, 9, 0, Math.PI * 2);
    x.fill();
    x.textAlign = 'center';
    x.fillStyle = INK;
    x.font = `600 40px ${SANS}`;
    x.fillText(l.title, px(l.x), H * 0.56);
    x.fillStyle = MUTE;
    x.font = `500 28px ${MONO}`;
    x.fillText(l.sub, px(l.x), H * 0.88);
  }
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 8;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
