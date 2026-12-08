'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Engine, Hover, Readout } from '@/experience/silicon/engine';
import { chapters, type Vec3 } from '@/experience/silicon/chapters';
import { bankRects, blocks, BUS_Z, busStations, centerOf } from '@/experience/silicon/floorplan';
import {
  awards,
  education,
  experience,
  flagshipProjects,
  highlights,
  profile,
  projectBySlug,
  selectedProjects,
  skillGroups,
  skillLevelLabel,
  statusLabel,
  type Project,
} from '@/content';
import { formatPeriod, pad2 } from '@/lib/format';
import { useChipScroll } from './useChipScroll';
import s from './SiliconHome.module.css';

/** A line from a piece of text on the page to the place on the chip it describes. */
interface Leader {
  key: string;
  to: Vec3;
}

const blockOf = (slug: string) => blocks.find((b) => b.project === slug);
const anchorBlock = (id: string): Vec3 => {
  const b = blocks.find((x) => x.id === id)!;
  return centerOf(b.rect, 0.05);
};
const banks = bankRects();
const anchorBank = (i: number): Vec3 => centerOf(banks[i], 0.05);
const anchorStation = (id: string): Vec3 => [busStations[id], 0.05, BUS_Z];

type GlState = 'loading' | 'ready' | 'fallback';

export function SiliconHome({ standalone = false }: { standalone?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const [gl, setGl] = useState<GlState>('loading');
  const [motion, setMotion] = useState(true);
  const [menu, setMenu] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [hover, setHover] = useState<{ block?: string; bank?: number; station?: string; lead?: string }>({});
  const [dieHover, setDieHover] = useState<string | null>(null);
  const [wide, setWide] = useState(true);

  const pRef = useRef(0);
  const { register, scrollTo, active } = useChipScroll(chapters.length, (p) => {
    pRef.current = p;
    engineRef.current?.setProgress(p);
  });

  // ── motion preference: system setting first, then the reader's own choice ──
  useEffect(() => {
    const stored = localStorage.getItem('sd1-motion');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reading a browser-only preference once
    setMotion(stored ? stored === 'on' : !reduced);
  }, []);
  useEffect(() => {
    engineRef.current?.setMotion(motion);
    document.documentElement.dataset.motion = motion ? 'on' : 'off';
  }, [motion]);
  const toggleMotion = () => {
    setMotion((m) => {
      localStorage.setItem('sd1-motion', m ? 'off' : 'on');
      return !m;
    });
  };

  // ── page-level behaviour this page needs and no other page wants ──
  useEffect(() => {
    const html = document.documentElement;
    html.classList.add(s.snap);
    const prevPad = html.style.scrollPaddingTop;
    html.style.scrollPaddingTop = '0px';
    return () => {
      html.classList.remove(s.snap);
      html.style.scrollPaddingTop = prevPad;
    };
  }, []);

  // ── layout: text beside the chip, or text under it ──
  useEffect(() => {
    const q = () => {
      const w = window.innerWidth >= 900 && window.innerWidth / window.innerHeight > 1.05;
      setWide(w);
      engineRef.current?.setLayout(w ? 'wide' : 'tall');
    };
    q();
    window.addEventListener('resize', q);
    return () => window.removeEventListener('resize', q);
  }, []);

  // ── the readouts, leaders and labels are written straight to the DOM every frame ──
  const readRefs = useRef<Record<string, HTMLElement | null>>({});
  const leaderRefs = useRef<(SVGGElement | null)[]>([]);
  const labelRefs = useRef<(HTMLElement | null)[]>([]);
  const tipRef = useRef<HTMLDivElement>(null);
  const leadersRef = useRef<Leader[]>([]);
  const wideRef = useRef(wide);
  useEffect(() => {
    wideRef.current = wide;
  }, [wide]);

  const onFrame = useCallback((r: Readout) => {
    const e = engineRef.current;
    if (!e) return;
    const rr = readRefs.current;
    if (rr.mag) rr.mag.textContent = `${r.mag.toFixed(1)}×`;
    if (rr.x) rr.x.textContent = `${Math.round(r.x).toString().padStart(5, ' ')}`;
    if (rr.y) rr.y.textContent = `${Math.round(r.y).toString().padStart(5, ' ')}`;
    if (rr.focus) rr.focus.textContent = `${r.focus.toFixed(2)} mm`;

    // leaders only once the camera has arrived, so nothing moves while you read
    const settle = Math.max(0, 1 - Math.abs(r.p - Math.round(r.p)) * 5);
    const list = leadersRef.current;
    leaderRefs.current.forEach((g, i) => {
      if (!g) return;
      const L = list[i];
      const el = L && wideRef.current ? document.querySelector<HTMLElement>(`[data-lead="${L.key}"]`) : null;
      if (!L || !el) {
        g.style.opacity = '0';
        return;
      }
      const a = el.getBoundingClientRect();
      const b = e.project(L.to);
      const vis = b.visible && a.bottom > 0 && a.top < window.innerHeight;
      const sx = a.right + 14, sy = a.top + Math.min(a.height / 2, 18);
      const kx = sx + 28;
      g.style.opacity = vis ? String(settle) : '0';
      g.children[0].setAttribute('d', `M${sx},${sy} H${kx} L${b.x},${b.y}`);
      g.children[1].setAttribute('cx', String(b.x));
      g.children[1].setAttribute('cy', String(b.y));
      g.children[2].setAttribute('cx', String(sx));
      g.children[2].setAttribute('cy', String(sy));
    });

    // silicon designators float on the blocks in the overview shots
    const wLabels = Math.max(0, 1 - Math.abs(r.p - 1) * 1.6, 1 - Math.abs(r.p - 4) * 1.6) * (wideRef.current ? 1 : 0.85);
    labelRefs.current.forEach((el, i) => {
      if (!el) return;
      const b = blocks[i];
      const q = e.project(centerOf(b.rect, 0.05));
      el.style.transform = `translate3d(${q.x}px, ${q.y}px, 0) translate(-50%, -50%)`;
      el.style.opacity = q.visible ? String(wLabels) : '0';
    });
  }, []);

  // ── start the engine only after the page is on screen, and only with WebGL ──
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const probe = document.createElement('canvas');
    const ok = !!(probe.getContext('webgl2') ?? probe.getContext('webgl'));
    if (!ok) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- capability detection runs once on mount
      setGl('fallback');
      return;
    }
    let disposed = false;
    let engine: Engine | null = null;
    const start = () =>
      import('@/experience/silicon/engine')
        .then(({ createEngine }) => {
          if (disposed) return;
          engine = createEngine(canvas, {
            motion: document.documentElement.dataset.motion !== 'off',
            profile: { name: profile.name, role: profile.role },
            onFrame,
            onReady: () => setGl('ready'),
          });
          engine.setLayout(wideRef.current ? 'wide' : 'tall');
          engine.setProgress(pRef.current);
          engineRef.current = engine;
        })
        .catch(() => setGl('fallback'));
    const idle = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    if (idle) idle(start, { timeout: 600 });
    else setTimeout(start, 60);
    return () => {
      disposed = true;
      engine?.dispose();
      engineRef.current = null;
    };
  }, [onFrame]);

  // ── what the chip should emphasise ──
  useEffect(() => {
    const blockId = hover.block ?? dieHover ?? undefined;
    const h: Hover = { blocks: blockId ? [blockId] : [], bank: hover.bank ?? null, station: hover.station ?? null };
    engineRef.current?.setHover(h);
  }, [hover, dieHover, gl]);

  useEffect(() => {
    const b = open ? blockOf(open) : undefined;
    engineRef.current?.setFocus(b ? b.id : null);
  }, [open, gl]);

  // ── leaders for the chapter being read ──
  useEffect(() => {
    const L: Leader[] = [];
    const id = chapters[active].id;
    if (id === 'startup') {
      L.push({ key: 'creditouch', to: anchorBlock('creditouch') }, { key: 'gstverify', to: anchorBlock('gstverify') });
    } else if (id === 'experience' && hover.station) {
      L.push({ key: `xp-${hover.station}`, to: anchorStation(hover.station) });
    } else if (id === 'projects' && hover.block) {
      L.push({ key: `pj-${hover.block}`, to: anchorBlock(hover.block) });
    } else if (id === 'skills' && hover.bank !== undefined) {
      L.push({ key: `sk-${hover.bank}`, to: anchorBank(hover.bank) });
    } else if (id === 'achievements') {
      L.push({ key: 'art', to: anchorBlock('art') });
    }
    leadersRef.current = L;
  }, [active, hover]);

  // ── pointing at the die itself ──
  useEffect(() => {
    const onMove = (ev: PointerEvent) => {
      const e = engineRef.current;
      if (!e) return;
      e.setPointer((ev.clientX / window.innerWidth) * 2 - 1, (ev.clientY / window.innerHeight) * 2 - 1);
      const t = ev.target as HTMLElement | null;
      const overUi = t?.closest('[data-panel], a, button, [role="dialog"], nav, header');
      let id: string | null = null;
      if (!overUi && ev.pointerType === 'mouse') {
        const hit = e.pick(ev.clientX, ev.clientY);
        const b = hit.block ? blocks.find((x) => x.id === hit.block) : undefined;
        if (b?.project) id = b.id;
      }
      setDieHover((prev) => (prev === id ? prev : id));
      const tip = tipRef.current;
      if (tip) {
        if (id) {
          const b = blocks.find((x) => x.id === id)!;
          const pj = projectBySlug(b.project!);
          tip.textContent = `${b.label} · ${pj?.name ?? ''} — click to open`;
          tip.style.transform = `translate3d(${ev.clientX + 16}px, ${ev.clientY + 14}px, 0)`;
          tip.style.opacity = '1';
        } else tip.style.opacity = '0';
      }
      document.body.style.cursor = id ? 'pointer' : '';
    };
    const onClick = (ev: MouseEvent) => {
      const e = engineRef.current;
      if (!e) return;
      const t = ev.target as HTMLElement | null;
      if (t?.closest('[data-panel], a, button, [role="dialog"], nav, header')) return;
      const hit = e.pick(ev.clientX, ev.clientY);
      const b = hit.block ? blocks.find((x) => x.id === hit.block) : undefined;
      if (b?.project) setOpen(b.project);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('click', onClick);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('click', onClick);
      document.body.style.cursor = '';
    };
  }, []);

  // ── keyboard ──
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(null);
        setMenu(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const go = (i: number) => {
    setMenu(false);
    scrollTo(i, motion);
  };

  const xpStations = useMemo(() => new Set(Object.keys(busStations)), []);
  const openProject = open ? projectBySlug(open) : undefined;
  const year = new Date().getFullYear();

  return (
    <div className={s.root} data-gl={gl} data-wide={wide ? '' : undefined}>
      <canvas ref={canvasRef} className={s.canvas} aria-hidden="true" />
      {gl === 'fallback' && <DieDiagram />}
      <div className={s.scrim} aria-hidden="true" />

      {/* leaders and labels */}
      <svg className={s.leaders} aria-hidden="true">
        {[0, 1].map((i) => (
          <g key={i} ref={(el) => void (leaderRefs.current[i] = el)} style={{ opacity: 0 }}>
            <path />
            <circle r="5" className={s.leadEnd} />
            <circle r="2" className={s.leadStart} />
          </g>
        ))}
      </svg>
      <div className={s.labels} aria-hidden="true">
        {blocks.map((b, i) => (
          <span key={b.id} ref={(el) => void (labelRefs.current[i] = el)} className={s.label} style={{ opacity: 0 }}>
            {b.label}
            {b.project && <em>{projectBySlug(b.project)?.name}</em>}
          </span>
        ))}
      </div>
      <div ref={tipRef} className={s.tip} aria-hidden="true" />

      {/* HUD */}
      <header className={s.top}>
        <a href="#hello" className={s.brand} onClick={(e) => (e.preventDefault(), go(0))}>
          <span className={s.brandMark}>SD-1</span>
          <span className={s.brandName}>{profile.name}</span>
        </a>
        <p className={s.status} aria-live="polite">
          <span className={s.statusIdx}>{chapters[active].index}</span>
          <span>{chapters[active].place}</span>
        </p>
        <div className={s.topRight}>
          <button type="button" className={s.hudBtn} onClick={toggleMotion} aria-pressed={!motion}>
            <span className={s.dot} data-on={motion ? '' : undefined} />
            Motion {motion ? 'on' : 'off'}
          </button>
          {!standalone && (
            <Link className={s.hudBtn} href="/resume">
              Résumé
            </Link>
          )}
          <button type="button" className={s.hudBtn} onClick={() => setMenu(true)} aria-expanded={menu} aria-controls="sd1-index">
            Index
          </button>
        </div>
      </header>

      <nav className={s.rail} aria-label="Chapters">
        <ol>
          {chapters.map((c, i) => (
            <li key={c.id}>
              <a
                href={`#${c.id}`}
                aria-current={active === i ? 'true' : undefined}
                onClick={(e) => (e.preventDefault(), go(i))}
                title={c.title}
              >
                <span className={s.railNum}>{c.index}</span>
                <span className={s.railName}>{c.title}</span>
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <dl className={s.readout} aria-hidden="true">
        <div>
          <dt>Mag</dt>
          <dd ref={(el) => void (readRefs.current.mag = el)}>1.0×</dd>
        </div>
        <div>
          <dt>X µm</dt>
          <dd ref={(el) => void (readRefs.current.x = el)}>0</dd>
        </div>
        <div>
          <dt>Y µm</dt>
          <dd ref={(el) => void (readRefs.current.y = el)}>0</dd>
        </div>
        <div>
          <dt>Focus</dt>
          <dd ref={(el) => void (readRefs.current.focus = el)}>—</dd>
        </div>
      </dl>

      {/* ───────────── the chapters ───────────── */}
      <main id="main" className={s.main}>
        {/* 00 */}
        <section id="hello" ref={register(0)} className={`${s.chapter} ${s.hero}`} aria-labelledby="h-hello">
          <div className={s.panel} data-panel>
            <p className={s.kicker} data-r>
              <span className={s.kIdx}>00</span> {profile.role}
            </p>
            <h1 id="h-hello" className={s.name} data-r>
              {profile.name.split(' ')[0]}
              <br />
              {profile.name.split(' ').slice(1).join(' ')}
            </h1>
            <p className={s.lede} data-r>
              {profile.headline}
            </p>
            <dl className={s.spec} data-r>
              <div>
                <dt>Now</dt>
                <dd>Co-founder &amp; CEO, CrediTouch · SDE Intern, COPIOUS</dd>
              </div>
              <div>
                <dt>Based in</dt>
                <dd>{profile.location}</dd>
              </div>
              <div>
                <dt>Status</dt>
                <dd>
                  <span className={s.live} /> {profile.availability.text}
                </dd>
              </div>
            </dl>
            <div className={s.actions} data-r>
              <a className={s.primary} href="#projects" onClick={(e) => (e.preventDefault(), go(4))}>
                See the work
              </a>
              <a className={s.secondary} href="#contact" onClick={(e) => (e.preventDefault(), go(7))}>
                Get in touch
              </a>
            </div>
            <p className={s.hint} data-r>
              This page is a processor. Scroll to open it, or jump anywhere from the Index.
            </p>
          </div>
        </section>

        {/* 01 */}
        <section id="about" ref={register(1)} className={s.chapter} aria-labelledby="h-about">
          <div className={s.panel} data-panel>
            <ChapterHead i={1} id="h-about" title="About" place="Lid off. The die underneath." />
            {profile.about.map((para, i) => (
              <p key={i} className={s.body} data-r>
                {para}
              </p>
            ))}
            <h3 className={s.minor} data-r>
              Characteristics
            </h3>
            <dl className={s.metrics} data-r>
              {highlights.map((m) => (
                <div key={m.label}>
                  <dt>{m.value}</dt>
                  <dd>{m.label}</dd>
                </div>
              ))}
            </dl>
            <p className={s.note} data-r>
              {education[0].credential} · {education[0].school} · {formatPeriod(education[0].period)}
            </p>
          </div>
        </section>

        {/* 02 */}
        <section id="startup" ref={register(2)} className={s.chapter} aria-labelledby="h-startup">
          <div className={s.panel} data-panel>
            <ChapterHead i={2} id="h-startup" title="Startup & product" place="Core 0 is the company. I/O 0 is the product people pay for." />
            <StartupEntry slug="creditouch" onOpen={setOpen} />
            <StartupEntry slug="gstverify" onOpen={setOpen} />
          </div>
        </section>

        {/* 03 */}
        <section id="experience" ref={register(3)} className={s.chapter} aria-labelledby="h-experience">
          <div className={s.panel} data-panel>
            <ChapterHead i={3} id="h-experience" title="Experience" place="Each role is a stop on the system bus." />
            <ol className={s.xp}>
              {experience.map((x) => {
                const station = xpStations.has(x.id) ? x.id : undefined;
                return (
                  <li
                    key={x.id}
                    data-r
                    data-lead={station ? `xp-${station}` : undefined}
                    onPointerEnter={() => station && setHover({ station })}
                    onPointerLeave={() => setHover({})}
                    onFocus={() => station && setHover({ station })}
                    onBlur={() => setHover({})}
                    tabIndex={station ? 0 : undefined}
                  >
                    <p className={s.xpWhen}>
                      {formatPeriod(x.period)} · {x.mode}
                    </p>
                    <h3 className={s.xpRole}>
                      {x.role} <span>· {x.org}</span>
                    </h3>
                    <p className={s.xpSum}>{x.summary}</p>
                    {x.highlights.length > 0 && (
                      <ul className={s.xpHi}>
                        {x.highlights.slice(0, 2).map((h) => (
                          <li key={h}>{h}</li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ol>
          </div>
        </section>

        {/* 04 */}
        <section id="projects" ref={register(4)} className={s.chapter} aria-labelledby="h-projects">
          <div className={s.panel} data-panel>
            <ChapterHead i={4} id="h-projects" title="Projects" place="Every block on this die is something I built. Point at one." />
            <ol className={s.pj}>
              {flagshipProjects.map((p, i) => {
                const b = blockOf(p.slug);
                return (
                  <li key={p.slug} data-r data-lead={b ? `pj-${b.id}` : undefined}>
                    <button
                      type="button"
                      className={s.pjBtn}
                      onClick={() => setOpen(p.slug)}
                      onPointerEnter={() => b && setHover({ block: b.id })}
                      onPointerLeave={() => setHover({})}
                      onFocus={() => b && setHover({ block: b.id })}
                      onBlur={() => setHover({})}
                    >
                      <span className={s.pjIdx}>{b?.label ?? pad2(i + 1)}</span>
                      <span className={s.pjName}>{p.name}</span>
                      <span className={s.pjTag}>{p.tagline}</span>
                      <span className={s.pjStatus}>{statusLabel[p.status]}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
            <h3 className={s.minor} data-r>
              Also shipped
            </h3>
            <ul className={s.also} data-r>
              {selectedProjects.map((p) => (
                <li key={p.slug}>
                  <button type="button" onClick={() => setOpen(p.slug)}>
                    <strong>{p.name}</strong> {p.tagline}
                  </button>
                </li>
              ))}
            </ul>
            {!standalone && (
              <p data-r>
                <Link className={s.textLink} href="/work">
                  Every project, with case studies →
                </Link>
              </p>
            )}
          </div>
        </section>

        {/* 05 */}
        <section id="skills" ref={register(5)} className={s.chapter} aria-labelledby="h-skills">
          <div className={s.panel} data-panel>
            <ChapterHead i={5} id="h-skills" title="Technical skills" place="The cache: one bank per discipline. Only what I can defend in an interview." />
            <div className={s.skills}>
              {skillGroups.map((g, i) => (
                <div
                  key={g.id}
                  className={s.skill}
                  data-r
                  data-lead={`sk-${i}`}
                  tabIndex={0}
                  onPointerEnter={() => setHover({ bank: i })}
                  onPointerLeave={() => setHover({})}
                  onFocus={() => setHover({ bank: i })}
                  onBlur={() => setHover({})}
                >
                  <h3>
                    <span>B{i}</span> {g.label}
                  </h3>
                  <ul>
                    {g.skills.map((k) => (
                      <li key={k.name} title={k.evidence ? `Used in ${k.evidence}` : undefined}>
                        <i data-level={k.level} aria-label={skillLevelLabel[k.level]} />
                        {k.name}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <p className={s.legend} data-r>
              <i data-level="strong" /> Strong <i data-level="proficient" /> Proficient <i data-level="working" /> Working knowledge
            </p>
          </div>
        </section>

        {/* 06 */}
        <section id="achievements" ref={register(6)} className={s.chapter} aria-labelledby="h-achievements">
          <div className={s.panel} data-panel>
            <ChapterHead i={6} id="h-achievements" title="Achievements" place="Engineers hide art in the corner of the die. This is mine." lead="art" />
            <ol className={s.awards}>
              {awards.map((a) => (
                <li key={a.title + a.detail} data-r>
                  <span className={s.awYear}>{a.year ?? '—'}</span>
                  <div>
                    <h3>{a.title}</h3>
                    <p>{a.detail}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* 07 */}
        <section id="contact" ref={register(7)} className={`${s.chapter} ${s.contact}`} aria-labelledby="h-contact">
          <div className={s.panel} data-panel>
            <ChapterHead i={7} id="h-contact" title="Contact" place="Every pin leads somewhere. These ones lead to me." />
            <p className={s.big} data-r>
              Building something that has to work? Let’s talk.
            </p>
            <div className={s.mailRow} data-r>
              <a className={s.mail} href={`mailto:${profile.email}`}>
                {profile.email}
              </a>
              <CopyButton text={profile.email} />
            </div>
            <ul className={s.socials} data-r>
              {profile.links.map((l) => (
                <li key={l.href}>
                  <a href={l.href} target="_blank" rel="noreferrer">
                    {l.label} ↗
                  </a>
                </li>
              ))}
              {!standalone && (
                <li>
                  <Link href="/resume">Résumé</Link>
                </li>
              )}
            </ul>
            <p className={s.note} data-r>
              {profile.location} · {profile.availability.text}
            </p>
            <p className={s.foot}>
              © {year} {profile.name}. The chip, the shaders and the code are hand-made.
            </p>
          </div>
        </section>
      </main>

      {/* index */}
      {menu && (
        <div className={s.menu} id="sd1-index" role="dialog" aria-modal="true" aria-label="Index">
          <button type="button" className={s.close} onClick={() => setMenu(false)} autoFocus>
            Close
          </button>
          <ol>
            {chapters.map((c, i) => (
              <li key={c.id}>
                <button type="button" onClick={() => go(i)} aria-current={active === i ? 'true' : undefined}>
                  <span>{c.index}</span>
                  {c.title}
                  <em>{c.place}</em>
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}

      {openProject && <ProjectDrawer project={openProject} standalone={standalone} onClose={() => setOpen(null)} />}
    </div>
  );
}

function ChapterHead({ i, id, title, place, lead }: { i: number; id: string; title: string; place: string; lead?: string }) {
  return (
    <div className={s.head}>
      <p className={s.kicker} data-r>
        <span className={s.kIdx}>{pad2(i)}</span> {chapters[i].place}
      </p>
      <h2 id={id} className={s.title} data-r data-lead={lead}>
        {title}
      </h2>
      <p className={s.place} data-r>
        {place}
      </p>
    </div>
  );
}

function StartupEntry({ slug, onOpen }: { slug: string; onOpen: (s: string) => void }) {
  const p = projectBySlug(slug);
  if (!p) return null;
  const b = blockOf(slug);
  return (
    <article className={s.startup} data-r>
      <p className={s.xpWhen}>
        {b?.label} · {formatPeriod(p.period)} · {statusLabel[p.status]}
      </p>
      <h3 className={s.stName} data-lead={slug}>
        {p.name}
      </h3>
      <p className={s.stTag}>{p.tagline}</p>
      <p className={s.body}>{p.summary}</p>
      {p.metrics && (
        <dl className={s.stMetrics}>
          {p.metrics.map((m) => (
            <div key={m.label}>
              <dt>{m.value}</dt>
              <dd>{m.label}</dd>
            </div>
          ))}
        </dl>
      )}
      <button type="button" className={s.textLink} onClick={() => onOpen(slug)}>
        Open {p.name} →
      </button>
    </article>
  );
}

function ProjectDrawer({ project: p, standalone, onClose }: { project: Project; standalone: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>('button')?.focus();
    return () => prev?.focus?.();
  }, [p.slug]);
  const b = blockOf(p.slug);
  return (
    <div className={s.drawerWrap} onClick={onClose}>
      <aside
        ref={ref}
        className={s.drawer}
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-title"
        onClick={(e) => e.stopPropagation()}
        data-panel
      >
        <button type="button" className={s.close} onClick={onClose}>
          Close
        </button>
        <p className={s.kicker}>
          {b ? <span className={s.kIdx}>{b.label}</span> : null} {formatPeriod(p.period)} · {statusLabel[p.status]}
        </p>
        <h2 id="drawer-title" className={s.dTitle}>
          {p.name}
        </h2>
        <p className={s.stTag}>{p.tagline}</p>
        <p className={s.body}>{p.summary}</p>
        <dl className={s.spec}>
          <div>
            <dt>Role</dt>
            <dd>{p.role}</dd>
          </div>
          <div>
            <dt>Team</dt>
            <dd>{p.team}</dd>
          </div>
          {p.org && (
            <div>
              <dt>At</dt>
              <dd>{p.org}</dd>
            </div>
          )}
          {p.award && (
            <div>
              <dt>Award</dt>
              <dd>{p.award}</dd>
            </div>
          )}
        </dl>
        {p.metrics && (
          <dl className={s.stMetrics}>
            {p.metrics.map((m) => (
              <div key={m.label}>
                <dt>{m.value}</dt>
                <dd>{m.label}</dd>
              </div>
            ))}
          </dl>
        )}
        {p.caseStudy && (
          <>
            <h3 className={s.minor}>What I built</h3>
            <ul className={s.built}>
              {p.caseStudy.built.map((f) => (
                <li key={f.title}>
                  <strong>{f.title}.</strong> {f.body}
                </li>
              ))}
            </ul>
          </>
        )}
        <h3 className={s.minor}>Stack</h3>
        <p className={s.stack}>{p.stack.join(' · ')}</p>
        <div className={s.dLinks}>
          {p.links?.map((l) => (
            <a key={l.href} href={l.href} target="_blank" rel="noreferrer" className={s.secondary}>
              {l.label} ↗
            </a>
          ))}
          {p.caseStudy && !standalone && (
            <Link href={`/work/${p.slug}`} className={s.primary}>
              Read the case study
            </Link>
          )}
        </div>
      </aside>
    </div>
  );
}

function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={s.hudBtn}
      onClick={() => {
        navigator.clipboard?.writeText(text).then(
          () => {
            setDone(true);
            setTimeout(() => setDone(false), 1600);
          },
          () => undefined,
        );
      }}
    >
      {done ? 'Copied' : 'Copy'}
    </button>
  );
}

/** Without WebGL the floorplan is still worth seeing: drawn flat, from the same data. */
function DieDiagram() {
  return (
    <svg className={s.diagram} viewBox="-11 -11 22 22" aria-hidden="true">
      <rect x="-10" y="-10" width="20" height="20" className={s.dgDie} />
      {blocks.map((b) => (
        <g key={b.id}>
          <rect x={b.rect.x0} y={b.rect.z0} width={b.rect.x1 - b.rect.x0} height={b.rect.z1 - b.rect.z0} className={s.dgBlock} />
          <text x={b.rect.x0 + 0.3} y={b.rect.z0 + 0.8} className={s.dgText}>
            {b.label}
          </text>
        </g>
      ))}
    </svg>
  );
}
