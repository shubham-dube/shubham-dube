'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Engine, Hover } from '@/experience/request/engine';
import type { Pickable } from '@/experience/request/build';
import { anchors, chapters, DEVICES, RACK_SLUGS, type Vec3 } from '@/experience/request/world';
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
import { useChapterScroll } from './useChapterScroll';
import { worldContent } from './world-content';
import s from './RequestHome.module.css';

/** A line from a piece of text on the page to the object in the world it describes. */
interface Leader {
  key: string;
  to: Vec3;
  dim?: boolean;
}

const rackOf = (slug: string) => RACK_SLUGS.indexOf(slug);
const rackLabel = (slug: string) => (rackOf(slug) >= 0 ? `Rack ${pad2(rackOf(slug) + 1)}` : undefined);

type GlState = 'loading' | 'ready' | 'fallback';

/** What the hover card says about a thing in the world. */
function describe(hit: Pickable): { title: string; meta: string; body: string } | null {
  if (hit.kind === 'project') {
    const p = projectBySlug(hit.id);
    if (!p) return null;
    return { title: p.name, meta: `${statusLabel[p.status]} · ${formatPeriod(p.period)} · click to open`, body: p.tagline };
  }
  if (hit.kind === 'device') {
    const x = experience.find((e) => e.id === hit.id);
    if (!x) return null;
    return { title: x.org, meta: `${x.role} · ${formatPeriod(x.period)}`, body: x.highlights[0] ?? x.summary };
  }
  const g = skillGroups[hit.index];
  if (!g) return null;
  return { title: g.label, meta: `Layer ${hit.index} of the stack`, body: g.skills.map((k) => k.name).join(' · ') };
}

export function RequestHome({ standalone = false }: { standalone?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const [gl, setGl] = useState<GlState>('loading');
  const [motion, setMotion] = useState(true);
  const [menu, setMenu] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [hover, setHover] = useState<{ project?: string; skill?: number; device?: string }>({});
  const [pointed, setPointed] = useState<Pickable | null>(null);
  const [wide, setWide] = useState(true);

  const pRef = useRef(0);
  const { register, scrollTo, active } = useChapterScroll(chapters.length, (p) => {
    pRef.current = p;
    engineRef.current?.setProgress(p);
  });

  // ── motion preference: system setting first, then the reader's own choice ──
  useEffect(() => {
    const stored = localStorage.getItem('request-motion');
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
      localStorage.setItem('request-motion', m ? 'off' : 'on');
      return !m;
    });
  };

  // ── page-level behaviour this page needs and no other page wants ──
  useEffect(() => {
    const html = document.documentElement;
    const prevPad = html.style.scrollPaddingTop;
    html.style.scrollPaddingTop = '0px';
    return () => {
      html.style.scrollPaddingTop = prevPad;
    };
  }, []);

  // ── layout: text beside the scene, or text under it ──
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
  const leaderRefs = useRef<(SVGGElement | null)[]>([]);
  const tipRef = useRef<HTMLDivElement>(null);
  const leadersRef = useRef<Leader[]>([]);
  const wideRef = useRef(wide);
  useEffect(() => {
    wideRef.current = wide;
  }, [wide]);

  const onFrame = useCallback((p: number) => {
    const e = engineRef.current;
    if (!e) return;
    // leaders only once the camera has arrived, so nothing moves while you read
    const settle = Math.max(0, 1 - Math.abs(p - Math.round(p)) * 5);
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
      // leave the text from the side that faces the object
      const from = el.dataset.leadFrom ?? (a.left + a.width / 2 > b.x ? 'left' : 'right');
      let sx: number, sy: number, d: string;
      if (from === 'top') {
        sx = a.left + Math.min(a.width / 2, 40);
        sy = a.top - 12;
        d = `M${sx},${sy} V${sy - 26} L${b.x},${b.y}`;
      } else {
        const dir = from === 'left' ? -1 : 1;
        sx = (dir < 0 ? a.left : a.right) + dir * 14;
        sy = a.top + Math.min(a.height / 2, 18);
        d = `M${sx},${sy} H${sx + dir * 28} L${b.x},${b.y}`;
      }
      g.style.opacity = vis ? String(settle * (L.dim ? 0.45 : 1)) : '0';
      g.children[0].setAttribute('d', d);
      g.children[1].setAttribute('cx', String(b.x));
      g.children[1].setAttribute('cy', String(b.y));
      g.children[2].setAttribute('cx', String(sx));
      g.children[2].setAttribute('cy', String(sy));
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
      import('@/experience/request/engine')
        .then(({ createEngine }) => {
          if (disposed) return;
          engine = createEngine(canvas, {
            motion: document.documentElement.dataset.motion !== 'off',
            // the standalone preview is served from a sub-path, so its assets are relative
            content: worldContent(standalone ? profile.photo?.replace(/^\//, '') : profile.photo),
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
  }, [onFrame, standalone]);

  // ── what the world should emphasise ──
  useEffect(() => {
    const h: Hover = {
      project: hover.project ?? (pointed?.kind === 'project' ? pointed.id : null),
      skill: hover.skill ?? (pointed?.kind === 'skill' ? pointed.index : null),
      device: hover.device ?? (pointed?.kind === 'device' ? pointed.id : null),
    };
    engineRef.current?.setHover(h);
  }, [hover, pointed, gl]);

  useEffect(() => {
    engineRef.current?.setFocus(open);
  }, [open, gl]);

  // ── leaders for the chapter being read ──
  useEffect(() => {
    const L: Leader[] = [];
    const id = chapters[active].id;
    if (id === 'startup') {
      L.push({ key: 'creditouch', to: anchors.server('creditouch') }, { key: 'gstverify', to: anchors.server('gstverify') });
    } else if (id === 'experience') {
      // every job is tied to the thing it shipped; the one you point at is brightest
      const on = hover.device ?? (pointed?.kind === 'device' ? pointed.id : undefined);
      for (const d of DEVICES) L.push({ key: `xp-${d.id}`, to: anchors.device(d.id), dim: !!on && on !== d.id });
    } else if (id === 'projects' && hover.project && rackOf(hover.project) >= 0) {
      L.push({ key: `pj-${hover.project}`, to: anchors.rack(hover.project) });
    } else if (id === 'skills' && hover.skill !== undefined) {
      L.push({ key: `sk-${hover.skill}`, to: anchors.layer(hover.skill) });
    } else if (id === 'achievements') {
      L.push({ key: 'resp', to: anchors.response() });
    }
    leadersRef.current = L;
  }, [active, hover, pointed]);

  // ── pointing at things in the world ──
  useEffect(() => {
    const onMove = (ev: PointerEvent) => {
      const e = engineRef.current;
      if (!e) return;
      e.setPointer((ev.clientX / window.innerWidth) * 2 - 1, (ev.clientY / window.innerHeight) * 2 - 1);
      const t = ev.target as HTMLElement | null;
      const overUi = t?.closest('[data-panel], a, button, [role="dialog"], nav, header');
      const hit = !overUi && ev.pointerType === 'mouse' ? e.pick(ev.clientX, ev.clientY) : null;
      setPointed((prev) => (prev?.kind === hit?.kind && prev?.id === hit?.id ? prev : hit));
      const tip = tipRef.current;
      if (tip) {
        const card = hit ? describe(hit) : null;
        if (card) {
          const [t, m, b] = tip.children as unknown as HTMLElement[];
          t.textContent = card.title;
          m.textContent = card.meta;
          b.textContent = card.body;
          // keep the card on screen, on the side away from the edge
          const flip = ev.clientX > window.innerWidth - 360;
          tip.style.transform = `translate3d(${flip ? ev.clientX - 336 : ev.clientX + 18}px, ${Math.min(ev.clientY + 16, window.innerHeight - 180)}px, 0)`;
          tip.style.opacity = '1';
        } else tip.style.opacity = '0';
      }
      document.body.style.cursor = hit ? (hit.kind === 'project' ? 'pointer' : 'help') : '';
    };
    const onClick = (ev: MouseEvent) => {
      const e = engineRef.current;
      if (!e) return;
      const t = ev.target as HTMLElement | null;
      if (t?.closest('[data-panel], a, button, [role="dialog"], nav, header')) return;
      const hit = e.pick(ev.clientX, ev.clientY);
      if (hit?.kind === 'project') setOpen(hit.id);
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

  const jobs = useMemo(() => DEVICES.map((d) => experience.find((x) => x.id === d.id)).filter((x) => x !== undefined), []);
  const campus = experience.filter((x) => x.kind === 'campus');
  const half = Math.ceil(skillGroups.length / 2);
  // the headline as a short statement and the sentence that follows it
  const [lead, ...restParts] = profile.headline.split(':');
  const rest = restParts.join(':').trim().replace(/^./, (c) => c.toUpperCase());
  const openProject = open ? projectBySlug(open) : undefined;
  const year = new Date().getFullYear();

  return (
    <div className={s.root} data-gl={gl} data-wide={wide ? '' : undefined}>
      <canvas ref={canvasRef} className={s.canvas} aria-hidden="true" />
      {gl === 'fallback' && <RouteDiagram />}
      <div className={s.scrim} aria-hidden="true" />

      {/* leaders and labels */}
      <svg className={s.leaders} aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <g key={i} ref={(el) => void (leaderRefs.current[i] = el)} style={{ opacity: 0 }}>
            <path />
            <circle r="5" className={s.leadEnd} />
            <circle r="2" className={s.leadStart} />
          </g>
        ))}
      </svg>
      <div ref={tipRef} className={s.tip} aria-hidden="true">
        <strong />
        <span />
        <p />
      </div>

      {/* HUD */}
      <header className={s.top}>
        <a href="#hello" className={s.brand} onClick={(e) => (e.preventDefault(), go(0))}>
          <span className={s.brandMark}>SD</span>
          <span className={s.brandName}>{profile.name}</span>
        </a>
        <nav className={s.ticks} aria-label="Chapters">
          <ol>
            {chapters.map((c, i) => (
              <li key={c.id}>
                <a href={`#${c.id}`} aria-current={active === i ? 'true' : undefined} onClick={(e) => (e.preventDefault(), go(i))}>
                  <span className={s.tickNum}>{c.index}</span>
                  <span className={s.tickName}>{c.title}</span>
                </a>
              </li>
            ))}
          </ol>
        </nav>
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
          <button type="button" className={s.hudBtn} onClick={() => setMenu(true)} aria-expanded={menu} aria-controls="site-index">
            Index
          </button>
        </div>
      </header>

      {/* ───────────── the chapters ───────────── */}
      <main id="main" className={s.main}>
        {/* 00 · the phone carries my name; the words around it say what I do */}
        <section id="hello" ref={register(0)} className={`${s.chapter} ${s.hero}`} aria-labelledby="h-hello">
          <div className={`${s.panel} ${s.heroL}`} data-panel>
            <p className={s.kicker} data-r>
              <span className={s.kIdx}>00</span> {profile.role}
            </p>
            <h1 id="h-hello" className={s.statement} data-r>
              <span className={s.sr}>{profile.name}: </span>
              {lead}
            </h1>
            <p className={s.lede} data-r>
              {rest}
            </p>
          </div>
          <div className={`${s.panel} ${s.heroR}`} data-panel>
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
              Scroll to send a request through everything I build. Point at anything in the scene to read about it.
            </p>
          </div>
        </section>

        {/* 01 · phone left, text right */}
        <section id="about" ref={register(1)} className={`${s.chapter} ${s.right}`} aria-labelledby="h-about">
          <div className={s.panel} data-panel>
            <ChapterHead i={1} id="h-about" title="About" place="You tapped. The request leaves your phone, and this is who it is going to meet." />
            <p className={s.body} data-r>
              {profile.about[0]}
            </p>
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
            <div className={`${s.more} ${s.aboutMore}`}>
              {profile.about.slice(1).map((para, i) => (
                <p key={i} className={s.body}>
                  {para}
                </p>
              ))}
            </div>
          </div>
        </section>

        {/* 02 · one product either side of the servers */}
        <section id="startup" ref={register(2)} className={`${s.chapter} ${s.split}`} aria-labelledby="h-startup">
          <div className={`${s.panel} ${s.splitL}`} data-panel>
            <ChapterHead i={2} id="h-startup" title="Startup & product" place="First stop: the servers I run. CrediTouch sends reminders on four channels; GSTVerify answers paid API calls." />
            <StartupEntry slug="creditouch" onOpen={setOpen} />
          </div>
          <div className={`${s.panel} ${s.splitR}`} data-panel>
            <StartupEntry slug="gstverify" onOpen={setOpen} />
          </div>
        </section>

        {/* 03 · the devices above, one card under each */}
        <section id="experience" ref={register(3)} className={`${s.chapter} ${s.band}`} aria-labelledby="h-experience">
          <div className={`${s.panel} ${s.bandPanel}`} data-panel>
            <ChapterHead
              i={3}
              id="h-experience"
              title="Experience"
              place="What I shipped at each job, standing on a timeline, oldest on the left. Each one wakes as the request passes."
            />
            <ol className={s.xp}>
              {jobs.map((x) => (
                <li
                  key={x.id}
                  data-r
                  data-lead={`xp-${x.id}`}
                  data-lead-from="top"
                  data-on={hover.device === x.id || (pointed?.kind === 'device' && pointed.id === x.id) ? '' : undefined}
                  onPointerEnter={() => setHover({ device: x.id })}
                  onPointerLeave={() => setHover({})}
                  onFocus={() => setHover({ device: x.id })}
                  onBlur={() => setHover({})}
                  tabIndex={0}
                >
                  <p className={s.xpWhen}>
                    {formatPeriod(x.period)} · {x.mode}
                  </p>
                  <h3 className={s.xpRole}>
                    {x.org} <span>{x.role}</span>
                  </h3>
                  <div className={s.more}>
                    <p className={s.xpSum}>{x.summary}</p>
                    {x.highlights[0] && <p className={s.xpHi}>{x.highlights[0]}</p>}
                  </div>
                </li>
              ))}
            </ol>
            {campus.length > 0 && (
              <p className={s.note} data-r>
                On campus: {campus.map((x) => `${x.role}, ${x.org} (${formatPeriod(x.period)})`).join(' · ')}
              </p>
            )}
          </div>
        </section>

        {/* 04 · racks left, list right */}
        <section id="projects" ref={register(4)} className={`${s.chapter} ${s.right}`} aria-labelledby="h-projects">
          <div className={s.panel} data-panel>
            <ChapterHead i={4} id="h-projects" title="Projects" place="The data centre. Every rack runs something I built. Point at one, or open it." />
            <ol className={s.pj}>
              {flagshipProjects.map((p, i) => {
                return (
                  <li key={p.slug} data-r data-lead={`pj-${p.slug}`}>
                    <button
                      type="button"
                      className={s.pjBtn}
                      onClick={() => setOpen(p.slug)}
                      onPointerEnter={() => setHover({ project: p.slug })}
                      onPointerLeave={() => setHover({})}
                      onFocus={() => setHover({ project: p.slug })}
                      onBlur={() => setHover({})}
                    >
                      <span className={s.pjIdx}>{rackLabel(p.slug) ?? pad2(i + 1)}</span>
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
                  <button type="button" onClick={() => setOpen(p.slug)} title={p.tagline}>
                    {p.name}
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

        {/* 05 · layers either side of the stack */}
        <section id="skills" ref={register(5)} className={`${s.chapter} ${s.split}`} aria-labelledby="h-skills">
          <div className={`${s.panel} ${s.splitL}`} data-panel>
            <ChapterHead i={5} id="h-skills" title="Technical skills" place="The stack every request runs on, one layer per discipline. Only what I can defend in an interview." />
            <div className={s.skills}>
              {skillGroups.slice(0, half).map((g, j) => {
                const i = j + 0;
                return (
                  <div
                    key={g.id}
                    className={s.skill}
                    data-r
                    data-lead={`sk-${i}`}
                    tabIndex={0}
                    onPointerEnter={() => setHover({ skill: i })}
                    onPointerLeave={() => setHover({})}
                    onFocus={() => setHover({ skill: i })}
                    onBlur={() => setHover({})}
                  >
                    <h3>
                      <span>L{i}</span> {g.label}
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
                );
              })}
            </div>
          </div>
          <div className={`${s.panel} ${s.splitR}`} data-panel>
            <div className={s.skills}>
              {skillGroups.slice(half).map((g, j) => {
                const i = j + half;
                return (
                  <div
                    key={g.id}
                    className={s.skill}
                    data-r
                    data-lead={`sk-${i}`}
                    tabIndex={0}
                    onPointerEnter={() => setHover({ skill: i })}
                    onPointerLeave={() => setHover({})}
                    onFocus={() => setHover({ skill: i })}
                    onBlur={() => setHover({})}
                  >
                    <h3>
                      <span>L{i}</span> {g.label}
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
                );
              })}
            </div>
            <p className={s.legend} data-r>
              <i data-level="strong" /> Strong <i data-level="proficient" /> Proficient <i data-level="working" /> Working knowledge
            </p>
          </div>
        </section>

        {/* 06 · text left, the response right */}
        <section id="achievements" ref={register(6)} className={s.chapter} aria-labelledby="h-achievements">
          <div className={s.panel} data-panel>
            <ChapterHead i={6} id="h-achievements" title="Achievements" place="200 OK. What came back from the work." lead="resp" />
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

        {/* 07 · phone left, text right */}
        <section id="contact" ref={register(7)} className={`${s.chapter} ${s.contact} ${s.right}`} aria-labelledby="h-contact">
          <div className={s.panel} data-panel>
            <ChapterHead i={7} id="h-contact" title="Contact" place="The response is back on your phone. It is me." />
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
              © {year} {profile.name}. The scene, the shaders and the code are hand-made.
            </p>
          </div>
        </section>
      </main>

      {/* index */}
      {menu && (
        <div className={s.menu} id="site-index" role="dialog" aria-modal="true" aria-label="Index">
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
  return (
    <article className={s.startup} data-r>
      <p className={s.xpWhen}>
        {p.context === 'founder' ? 'My startup' : 'My product'} · {formatPeriod(p.period)} · {statusLabel[p.status]}
      </p>
      <h3 className={s.stName} data-lead={slug}>
        {p.name}
      </h3>
      <p className={s.stTag}>{p.tagline}</p>
      <div className={s.more}>
        <p className={s.body}>{p.summary}</p>
      </div>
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
  const rack = rackLabel(p.slug);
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
          {rack ? <span className={s.kIdx}>{rack}</span> : null} {formatPeriod(p.period)} · {statusLabel[p.status]}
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

/** Without WebGL the route is still worth seeing: drawn flat, stop by stop. */
function RouteDiagram() {
  const stops = chapters.map((c) => c.place);
  return (
    <svg className={s.diagram} viewBox="0 0 220 220" aria-hidden="true">
      {stops.map((label, i) => {
        const a = (i / stops.length) * Math.PI * 2 - Math.PI / 2;
        const x = 110 + Math.cos(a) * 80, y = 110 + Math.sin(a) * 80;
        return (
          <g key={label}>
            <circle cx={x} cy={y} r="4" className={s.dgNode} />
            <text x={x} y={y + 14} className={s.dgText} textAnchor="middle">
              {label}
            </text>
          </g>
        );
      })}
      <circle cx="110" cy="110" r="80" className={s.dgRing} />
    </svg>
  );
}
