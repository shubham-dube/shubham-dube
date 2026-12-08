import { experience, flagshipProjects, profile, projectBySlug, skillGroups, statusLabel } from '@/content';
import type { WorldContent } from '@/experience/request/textures';
import { formatPeriod } from '@/lib/format';

/** The words the 3D world shows, taken from the same content as the page. */
export function worldContent(photo = profile.photo): WorldContent {
  const card = (slug: string) => {
    const p = projectBySlug(slug);
    return { name: p?.name ?? slug, status: p ? statusLabel[p.status] : '' };
  };
  return {
    name: profile.name,
    role: profile.role,
    location: profile.location.split('·')[0].trim(),
    photo,
    stats: [
      { value: '4', label: 'Play Store apps' },
      { value: '10,000+', label: 'On payroll I built' },
      { value: '120+', label: 'GSTVerify users' },
    ],
    now: experience.filter((x) => !x.period.end && x.kind !== 'campus').map((x) => `${x.role.split('·')[0].trim()}, ${x.org}`),
    tags: profile.interests,
    availability: profile.availability.text,
    email: profile.email,
    links: profile.links.map((l) => l.label),
    cards: [card('creditouch'), card('gstverify'), card('tripple-double')],
    servers: { creditouch: 'CREDITOUCH · API', gstverify: 'GSTVERIFY · API' },
    nodes: experience.map((x) => ({ id: x.id, org: x.org, role: x.role, years: formatPeriod(x.period) })),
    racks: flagshipProjects.map((p) => ({ slug: p.slug, name: p.name, tagline: p.tagline, status: statusLabel[p.status] })),
    layers: skillGroups.map((g) => ({ label: g.label, items: g.skills.map((s) => s.name).join(' · ') })),
  };
}
