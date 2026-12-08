import * as THREE from 'three';

/**
 * Everything in the world that carries words or light is drawn here on a
 * canvas: the phone's screens, server bezels, rack doors and name plates.
 * Words come from the page's content, passed in, so the engine holds no copy.
 */

export interface WorldContent {
  name: string;
  role: string;
  location: string;
  availability: string;
  email: string;
  links: string[];
  /** Portrait URL; drawn on the phone once it loads. */
  photo?: string;
  /** Headline numbers for the phone's profile screen. */
  stats: { value: string; label: string }[];
  /** What I am doing right now, as short chips. */
  now: string[];
  tags: string[];
  /** Cards on the phone's home screen. */
  cards: { name: string; status: string }[];
  servers: { creditouch: string; gstverify: string };
  nodes: { id: string; org: string; role: string; years: string }[];
  racks: { slug: string; name: string; tagline: string; status: string }[];
  layers: { label: string; items: string }[];
}

const SANS = 'Geist, "Helvetica Neue", Arial, sans-serif';
const MONO = '"Geist Mono", ui-monospace, Menlo, monospace';
const SERIF = '"Instrument Serif", Georgia, serif';
const CYAN = '#7fe6ff';

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!] as const;
}

export function tex(c: HTMLCanvasElement, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 8;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  return t;
}

function rr(x: CanvasRenderingContext2D, X: number, Y: number, W: number, H: number, R: number) {
  x.beginPath();
  x.roundRect(X, Y, W, H, R);
}

function fit(x: CanvasRenderingContext2D, text: string, max: number) {
  let t = text;
  while (x.measureText(t).width > max && t.length > 4) t = t.slice(0, -2);
  return t === text ? t : t.trimEnd() + '…';
}

function statusBar(x: CanvasRenderingContext2D, W: number, u: number) {
  x.fillStyle = '#e9edf2';
  x.font = `600 ${u * 3.4}px ${SANS}`;
  x.textBaseline = 'middle';
  x.fillText('9:41', u * 8, u * 6.4);
  // the island
  x.fillStyle = '#000';
  rr(x, W / 2 - u * 13, u * 2.6, u * 26, u * 7.6, u * 3.8);
  x.fill();
  // signal and battery
  x.fillStyle = '#e9edf2';
  for (let i = 0; i < 4; i++) x.fillRect(W - u * 25 + i * u * 2, u * 7.6 - i * u * 0.9 - u * 1.4, u * 1.3, u * 1.4 + i * u * 0.9);
  x.strokeStyle = '#e9edf2';
  x.lineWidth = u * 0.4;
  rr(x, W - u * 14.5, u * 4.9, u * 7, u * 3.2, u * 0.9);
  x.stroke();
  x.fillRect(W - u * 13.8, u * 5.6, u * 5, u * 1.8);
}

export const SCREEN_W = 720;
export const SCREEN_H = Math.round((720 * 15.2) / 7.4);

/** The phone's home screen: a profile of me, with the button the reader "taps". */
export function phoneHome(c: WorldContent) {
  const [cv] = canvas(SCREEN_W, SCREEN_H);
  drawHome(cv, c, null);
  return { texture: tex(cv), canvas: cv };
}

export function drawHome(cv: HTMLCanvasElement, c: WorldContent, photo: HTMLImageElement | null) {
  const x = cv.getContext('2d')!;
  const W = cv.width, H = cv.height;
  const u = W / 100;
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#0b1016');
  g.addColorStop(1, '#06080b');
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
  // cover with the portrait
  const top = u * 13, ch = u * 64;
  x.save();
  rr(x, u * 4, top, u * 92, ch, u * 5);
  x.clip();
  const cg = x.createLinearGradient(0, top, 0, top + ch);
  cg.addColorStop(0, '#1d4f63');
  cg.addColorStop(1, '#141b26');
  x.fillStyle = cg;
  x.fillRect(0, top, W, ch);
  if (photo) {
    const s = Math.max((u * 92) / photo.width, ch / photo.height);
    const pw = photo.width * s, ph = photo.height * s;
    // keep the face in frame: anchor the top of the photo, not its middle
    x.drawImage(photo, u * 50 - pw / 2, top - ph * 0.06, pw, ph);
  }
  const fade = x.createLinearGradient(0, top + ch * 0.45, 0, top + ch);
  fade.addColorStop(0, 'rgba(6,8,11,0)');
  fade.addColorStop(1, 'rgba(6,8,11,.92)');
  x.fillStyle = fade;
  x.fillRect(0, top, W, ch);
  x.restore();
  statusBar(x, W, u);
  x.textBaseline = 'alphabetic';
  // availability chip on the photo
  x.fillStyle = 'rgba(6,10,12,.7)';
  rr(x, u * 8, top + u * 4, u * 50, u * 7, u * 3.5);
  x.fill();
  x.fillStyle = '#6ee7a8';
  x.beginPath();
  x.arc(u * 12, top + u * 7.5, u * 1.1, 0, Math.PI * 2);
  x.fill();
  x.font = `500 ${u * 2.9}px ${SANS}`;
  x.fillText(fit(x, c.availability, u * 42), u * 15, top + u * 8.5);
  // name on the photo
  x.fillStyle = '#f4f6f8';
  x.font = `400 ${u * 11.5}px ${SERIF}`;
  x.fillText(c.name, u * 8, top + ch - u * 12);
  x.fillStyle = '#b8c1cc';
  x.font = `500 ${u * 3.4}px ${SANS}`;
  x.fillText(`${c.role} · ${c.location.split(' · ')[0]}`, u * 8.4, top + ch - u * 5);
  // stats
  let y = top + ch + u * 6;
  c.stats.slice(0, 3).forEach((st, i) => {
    const sx = u * 6 + i * u * 30;
    x.fillStyle = '#f2f4f7';
    x.font = `400 ${u * 7.4}px ${SERIF}`;
    x.fillText(st.value, sx, y + u * 6);
    x.fillStyle = '#8b94a1';
    x.font = `500 ${u * 2.4}px ${SANS}`;
    wrap(x, st.label, sx, y + u * 10.5, u * 26, u * 3);
  });
  y += u * 21;
  // now
  x.font = `500 ${u * 2.6}px ${MONO}`;
  x.fillStyle = '#6b7380';
  x.fillText('NOW', u * 6, y);
  y += u * 3;
  c.now.forEach((n) => {
    x.fillStyle = '#0f151c';
    rr(x, u * 6, y, u * 88, u * 9, u * 2.5);
    x.fill();
    x.fillStyle = CYAN;
    x.beginPath();
    x.arc(u * 10, y + u * 4.5, u * 1, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = '#e9edf2';
    x.font = `500 ${u * 3.3}px ${SANS}`;
    x.fillText(fit(x, n, u * 78), u * 13, y + u * 5.7);
    y += u * 11;
  });
  // tags
  y += u * 2;
  let tx = u * 6;
  x.font = `500 ${u * 2.8}px ${SANS}`;
  for (const t of c.tags) {
    const tw = x.measureText(t).width + u * 5;
    if (tx + tw > u * 94) {
      tx = u * 6;
      y += u * 7.5;
    }
    if (y > SCREEN_H - u * 52) break;
    x.strokeStyle = 'rgba(127,230,255,.35)';
    x.lineWidth = u * 0.3;
    rr(x, tx, y, tw, u * 6, u * 3);
    x.stroke();
    x.fillStyle = '#b8c1cc';
    x.fillText(t, tx + u * 2.5, y + u * 4.1);
    tx += tw + u * 2;
  }
  // the button
  const by = H - u * 42;
  const bg = x.createLinearGradient(0, by, 0, by + u * 15);
  bg.addColorStop(0, '#9becff');
  bg.addColorStop(1, '#5fd4f2');
  x.fillStyle = bg;
  rr(x, u * 7, by, u * 86, u * 15, u * 7.5);
  x.fill();
  x.fillStyle = '#04141a';
  x.font = `600 ${u * 4.8}px ${SANS}`;
  x.textAlign = 'center';
  x.fillText('Send request  →', W / 2, by + u * 9.4);
  x.fillStyle = '#6b7380';
  x.font = `500 ${u * 2.8}px ${MONO}`;
  x.fillText('GET /shubham', W / 2, by + u * 23);
  x.textAlign = 'left';
  x.fillStyle = '#e9edf2';
  rr(x, W / 2 - u * 17, H - u * 4, u * 34, u * 1.1, u * 0.6);
  x.fill();
}

function wrap(x: CanvasRenderingContext2D, text: string, X: number, Y: number, max: number, lh: number) {
  const words = text.split(' ');
  let line = '', yy = Y;
  for (const w of words) {
    const t = line ? `${line} ${w}` : w;
    if (x.measureText(t).width > max && line) {
      x.fillText(line, X, yy);
      line = w;
      yy += lh;
    } else line = t;
  }
  if (line) x.fillText(line, X, yy);
}

/** The phone after the round trip: the response is me. */
export function phoneResponse(c: WorldContent) {
  const W = SCREEN_W, H = SCREEN_H;
  const [cv, x] = canvas(W, H);
  const u = W / 100;
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#08141a');
  g.addColorStop(0.5, '#070a0e');
  g.addColorStop(1, '#06080b');
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
  statusBar(x, W, u);
  x.textBaseline = 'alphabetic';
  x.fillStyle = 'rgba(110,231,168,.14)';
  rr(x, u * 7, u * 18, u * 30, u * 8, u * 4);
  x.fill();
  x.fillStyle = '#6ee7a8';
  x.font = `600 ${u * 3.6}px ${MONO}`;
  x.fillText('200  OK', u * 11, u * 23.4);
  x.fillStyle = '#f2f4f7';
  x.font = `400 ${u * 10}px ${SERIF}`;
  x.fillText('Let’s build', u * 7, u * 44);
  x.fillText('something.', u * 7, u * 55);
  x.fillStyle = '#9aa3af';
  x.font = `500 ${u * 3.4}px ${SANS}`;
  x.fillText(`Response from ${c.name}`, u * 7.4, u * 63);
  // email card
  x.fillStyle = '#0f151c';
  rr(x, u * 7, u * 72, u * 86, u * 20, u * 3);
  x.fill();
  x.fillStyle = '#6b7380';
  x.font = `500 ${u * 2.8}px ${MONO}`;
  x.fillText('EMAIL', u * 11, u * 79);
  x.fillStyle = CYAN;
  x.font = `600 ${u * 5}px ${SANS}`;
  x.fillText(fit(x, c.email, u * 78), u * 11, u * 87.5);
  c.links.forEach((l, i) => {
    const y = u * 98 + i * u * 13;
    x.fillStyle = '#0f151c';
    rr(x, u * 7, y, u * 86, u * 10.5, u * 3);
    x.fill();
    x.fillStyle = '#eef1f4';
    x.font = `500 ${u * 4}px ${SANS}`;
    x.fillText(l, u * 11, y + u * 6.6);
    x.fillStyle = '#6b7380';
    x.textAlign = 'right';
    x.fillText('↗', u * 89, y + u * 6.6);
    x.textAlign = 'left';
  });
  x.fillStyle = '#6ee7a8';
  x.beginPath();
  x.arc(u * 9, H - u * 18.6, u * 1.1, 0, Math.PI * 2);
  x.fill();
  x.fillStyle = '#9aa3af';
  x.font = `500 ${u * 3}px ${SANS}`;
  x.fillText(fit(x, c.availability, u * 80), u * 12, H - u * 17.5);
  x.fillStyle = '#e9edf2';
  rr(x, W / 2 - u * 17, H - u * 4, u * 34, u * 1.1, u * 0.6);
  x.fill();
  return tex(cv);
}

/** Front of a 2U server: drive bays, vents, a label and status lights (lights go on the emissive canvas). */
export function serverBezel(label: string, seed: number) {
  const W = 1024, H = Math.round((1024 * 3.4) / 18);
  const [cv, x] = canvas(W, H);
  const [ev, e] = canvas(W, H);
  x.fillStyle = '#1b1e23';
  x.fillRect(0, 0, W, H);
  e.fillStyle = '#000';
  e.fillRect(0, 0, W, H);
  // ears
  x.fillStyle = '#2a2e35';
  x.fillRect(0, 0, 34, H);
  x.fillRect(W - 34, 0, 34, H);
  // drive bays
  for (let i = 0; i < 12; i++) {
    const bx = 60 + i * 44;
    x.fillStyle = '#121418';
    x.fillRect(bx, 18, 38, H - 36);
    x.fillStyle = '#2c3138';
    x.fillRect(bx + 4, 24, 30, 10);
    for (let k = 0; k < 7; k++) x.fillRect(bx + 6, 44 + k * 10, 26, 3);
    const on = (i * 7 + seed) % 5 !== 0;
    e.fillStyle = on ? '#3dffa0' : '#ffb347';
    e.fillRect(bx + 28, H - 32, 5, 5);
    x.fillStyle = on ? '#3dffa0' : '#ffb347';
    x.fillRect(bx + 28, H - 32, 5, 5);
  }
  // vents
  x.fillStyle = '#0d0f12';
  for (let i = 0; i < 26; i++) for (let k = 0; k < 7; k++) {
    x.beginPath();
    x.arc(640 + i * 12 + (k % 2) * 6, 26 + k * 18, 4.2, 0, Math.PI * 2);
    x.fill();
  }
  // label plate
  x.fillStyle = '#d9dde2';
  x.font = `600 22px ${MONO}`;
  x.fillText(label, 640, H - 20);
  e.fillStyle = '#7fe6ff';
  e.fillRect(W - 70, 20, 16, 6);
  x.fillStyle = '#7fe6ff';
  x.fillRect(W - 70, 20, 16, 6);
  return { color: tex(cv), emissive: tex(ev) };
}

/** A little icon tile for each reminder channel. */
export function channelTile(name: string) {
  const S = 256;
  const [cv, x] = canvas(S, S);
  x.fillStyle = 'rgba(10,16,22,.92)';
  rr(x, 8, 8, S - 16, S - 16, 36);
  x.fill();
  x.strokeStyle = 'rgba(127,230,255,.65)';
  x.lineWidth = 4;
  x.stroke();
  x.strokeStyle = CYAN;
  x.fillStyle = CYAN;
  x.lineWidth = 9;
  x.lineJoin = 'round';
  x.lineCap = 'round';
  const cx = S / 2, cy = 104;
  if (name === 'Email') {
    x.strokeRect(cx - 52, cy - 34, 104, 68);
    x.beginPath();
    x.moveTo(cx - 52, cy - 34);
    x.lineTo(cx, cy + 6);
    x.lineTo(cx + 52, cy - 34);
    x.stroke();
  } else if (name === 'WhatsApp') {
    x.beginPath();
    x.arc(cx, cy, 46, 0.6, Math.PI * 2 + 0.2);
    x.lineTo(cx - 50, cy + 52);
    x.closePath();
    x.stroke();
  } else if (name === 'SMS') {
    rr(x, cx - 54, cy - 40, 108, 68, 16);
    x.stroke();
    x.beginPath();
    x.moveTo(cx - 26, cy + 28);
    x.lineTo(cx - 34, cy + 48);
    x.lineTo(cx - 4, cy + 28);
    x.stroke();
    for (let i = -1; i <= 1; i++) {
      x.beginPath();
      x.arc(cx + i * 26, cy - 6, 6, 0, Math.PI * 2);
      x.fill();
    }
  } else {
    x.beginPath();
    x.moveTo(cx - 40, cy - 44);
    x.quadraticCurveTo(cx - 60, cy + 10, cx + 30, cy + 48);
    x.lineTo(cx + 46, cy + 28);
    x.lineTo(cx + 18, cy + 10);
    x.lineTo(cx + 6, cy + 22);
    x.quadraticCurveTo(cx - 16, cy + 6, cx - 22, cy - 14);
    x.lineTo(cx - 10, cy - 26);
    x.lineTo(cx - 24, cy - 54);
    x.closePath();
    x.stroke();
  }
  x.fillStyle = '#e9edf2';
  x.font = `600 30px ${SANS}`;
  x.textAlign = 'center';
  x.fillText(name, cx, S - 38);
  return tex(cv);
}

/** A rack door: rows of servers behind perforated metal, with their lights. */
export function rackDoor(seed: number) {
  const W = 320, H = Math.round((320 * 22) / 7);
  const [cv, x] = canvas(W, H);
  const [ev, e] = canvas(W, H);
  x.fillStyle = '#121418';
  x.fillRect(0, 0, W, H);
  e.fillStyle = '#000';
  e.fillRect(0, 0, W, H);
  let r = seed * 9301 + 49297;
  const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  const units = 34;
  const uh = (H - 40) / units;
  for (let i = 0; i < units; i++) {
    const y = 20 + i * uh;
    const filled = rnd() > 0.18;
    x.fillStyle = filled ? '#1f2329' : '#0c0e11';
    x.fillRect(16, y + 1, W - 32, uh - 2);
    if (!filled) continue;
    for (let k = 0; k < 3; k++) {
      if (rnd() < 0.5) continue;
      const c = rnd() > 0.85 ? '#ffb347' : rnd() > 0.5 ? '#3dffa0' : '#7fe6ff';
      e.fillStyle = c;
      e.fillRect(W - 60 + k * 12, y + uh / 2 - 2, 5, 4);
      x.fillStyle = c;
      x.fillRect(W - 60 + k * 12, y + uh / 2 - 2, 5, 4);
    }
    x.fillStyle = '#2c3138';
    x.fillRect(28, y + uh / 2 - 1, 120 + rnd() * 60, 2);
  }
  // perforation
  x.fillStyle = 'rgba(0,0,0,.35)';
  for (let yy = 0; yy < H; yy += 8) for (let xx = (yy / 8) % 2 ? 4 : 0; xx < W; xx += 8) x.fillRect(xx, yy, 3, 3);
  // frame and handle
  x.strokeStyle = '#2d3239';
  x.lineWidth = 12;
  x.strokeRect(6, 6, W - 12, H - 12);
  x.fillStyle = '#3a4048';
  x.fillRect(W - 30, H / 2 - 60, 8, 120);
  return { color: tex(cv), emissive: tex(ev) };
}

/** The plate above a project rack. */
export function rackPlate(r: { name: string; tagline: string; status: string }, i: number) {
  const W = 768, H = 300;
  const [cv, x] = canvas(W, H);
  x.clearRect(0, 0, W, H);
  x.fillStyle = 'rgba(8,11,15,.92)';
  rr(x, 4, 4, W - 8, H - 8, 18);
  x.fill();
  x.strokeStyle = 'rgba(127,230,255,.5)';
  x.lineWidth = 3;
  x.stroke();
  x.fillStyle = CYAN;
  x.font = `500 30px ${MONO}`;
  x.fillText(`RACK ${String(i + 1).padStart(2, '0')}  ·  ${r.status.toUpperCase()}`, 36, 62);
  x.fillStyle = '#f2f4f7';
  x.font = `400 104px ${SERIF}`;
  x.fillText(fit(x, r.name, W - 72), 32, 170);
  x.fillStyle = '#aab2bd';
  x.font = `500 32px ${SANS}`;
  x.fillText(fit(x, r.tagline, W - 72), 36, 236);
  return tex(cv);
}

/** Label on the front edge of a layer of the stack. */
export function layerPlate(l: { label: string; items: string }, i: number) {
  const W = 1024, H = 128;
  const [cv, x] = canvas(W, H);
  x.clearRect(0, 0, W, H);
  x.fillStyle = CYAN;
  x.font = `500 30px ${MONO}`;
  x.fillText(`L${i}`, 16, 52);
  x.fillStyle = '#f2f4f7';
  x.font = `600 50px ${SANS}`;
  x.fillText(l.label, 84, 56);
  x.fillStyle = '#9aa3af';
  x.font = `500 30px ${SANS}`;
  x.fillText(fit(x, l.items, W - 100), 86, 104);
  return tex(cv);
}

/** The floor: a faint engineering grid that fades into the dark. */
export function floorGrid() {
  const S = 512;
  const [cv, x] = canvas(S, S);
  x.fillStyle = '#07090c';
  x.fillRect(0, 0, S, S);
  x.strokeStyle = 'rgba(127,230,255,.07)';
  x.lineWidth = 2;
  for (let i = 0; i <= 8; i++) {
    x.beginPath();
    x.moveTo(i * 64, 0);
    x.lineTo(i * 64, S);
    x.moveTo(0, i * 64);
    x.lineTo(S, i * 64);
    x.stroke();
  }
  x.strokeStyle = 'rgba(127,230,255,.16)';
  x.lineWidth = 3;
  x.strokeRect(0, 0, S, S);
  const t = tex(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(60, 60);
  return t;
}
