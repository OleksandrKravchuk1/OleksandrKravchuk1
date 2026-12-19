// Draws assets/board-{dark,light}.svg from live GitHub data. No dependencies, Node 20+.
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const LOGIN = process.env.PROFILE_LOGIN ?? 'OleksandrKravchuk1';
const NAME = ['Oleksandr', 'Kravchuk'];
const ROLE = 'Web & mobile developer, Kyiv';

// Edit your stack here. Each row is a keyboard row; keys stretch to fill it.
const KEYS = [
  ['Expo', 'React Native', 'Reanimated', 'NativeWind'],
  ['React', 'Next.js', 'Tailwind CSS', 'TanStack Query'],
  ['NestJS', 'Prisma', 'Zod', 'Supabase', 'Stripe'],
  ['PostgreSQL', 'TypeScript', 'SQLite', 'Drizzle'],
];
const HERO_KEY = 'TypeScript';

const THEMES = {
  dark: { tile: '#1B1D22', ink: '#F4EFE6', sub: '#A9A59C', acc: '#FF7A3D', onAcc: '#24120A', heat: ['#2A2D34', '#6B3A24', '#A64F29', '#DE6A35', '#FF9A66'],
    caps: [['#EFE8DA', '#BDB5A4', '#25221C'], ['#8C9AAE', '#637085', '#12161D'], ['#EFE8DA', '#BDB5A4', '#25221C'], ['#8C9AAE', '#637085', '#12161D']], hero: ['#FF7A3D', '#BC4E1D', '#24120A'] },
  light: { tile: '#F1EEE7', ink: '#23211D', sub: '#66615A', acc: '#FF7A3D', onAcc: '#24120A', heat: ['#E0DBD0', '#FFC9AE', '#FF9F72', '#EE6C33', '#B3430F'],
    caps: [['#FFFFFF', '#CFC8BA', '#25221C'], ['#AAB6C7', '#7F8CA0', '#12161D'], ['#FFFFFF', '#CFC8BA', '#25221C'], ['#AAB6C7', '#7F8CA0', '#12161D']], hero: ['#FF7A3D', '#C4531F', '#24120A'] },
};
const LANG_COLORS = ['#FF7A3D', '#8C9AAE', '#E3B23C', '#5FA38C'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

async function fetchData() {
  const token = process.env.GITHUB_TOKEN;
  if (!token) throw new Error('GITHUB_TOKEN is not set');
  const query = `query($login:String!){user(login:$login){avatarUrl(size:200)
    contributionsCollection{contributionCalendar{totalContributions weeks{contributionDays{date contributionCount contributionLevel}}}}
    repositories(first:100,ownerAffiliations:OWNER,isFork:false,privacy:PUBLIC){nodes{languages(first:20,orderBy:{field:SIZE,direction:DESC}){edges{size node{name}}}}}}}`;
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { authorization: `bearer ${token}`, 'content-type': 'application/json', 'user-agent': LOGIN },
    body: JSON.stringify({ query, variables: { login: LOGIN } }),
  });
  const json = await res.json();
  if (!res.ok || json.errors) throw new Error(`GitHub API: ${res.status} ${JSON.stringify(json.errors ?? json)}`);
  const { user } = json.data;
  const levels = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };
  const calendar = user.contributionsCollection.contributionCalendar;
  const languages = {};
  for (const repo of user.repositories.nodes)
    for (const { size, node } of repo.languages.edges) languages[node.name] = (languages[node.name] ?? 0) + size;
  const img = await fetch(user.avatarUrl);
  const avatar = img.ok ? `data:${img.headers.get('content-type')};base64,${Buffer.from(await img.arrayBuffer()).toString('base64')}` : null;
  return {
    total: calendar.totalContributions,
    days: calendar.weeks.flatMap((w) => w.contributionDays.map((d) => [d.date, d.contributionCount, levels[d.contributionLevel]])),
    languages,
    avatar,
  };
}

const font = JSON.parse(await readFile(new URL('./glyphs.json', import.meta.url), 'utf8'));
const r1 = (n) => Math.round(n * 10) / 10;
const width = (s, size, w = 'b') => [...s].reduce((sum, ch) => sum + font[w].g[ch][0], 0) * (size / font[w].u);
// Text becomes outlines, so it looks the same on every device.
function text(s, x, y, size, fill, { w = 'b', anchor = 'start' } = {}) {
  const k = size / font[w].u;
  if (anchor !== 'start') x -= width(s, size, w) / (anchor === 'middle' ? 2 : 1);
  let pen = 0;
  const glyphs = [...s].map((ch) => {
    const [adv, d] = font[w].g[ch];
    const out = d ? `<path transform="translate(${pen})" d="${d}"/>` : '';
    pen += adv;
    return out;
  });
  return `<g fill="${fill}" transform="translate(${r1(x)} ${y}) scale(${k.toFixed(5)} ${(-k).toFixed(5)})">${glyphs.join('')}</g>`;
}
const rect = (x, y, w, h, r, fill, extra = '') => `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" rx="${r}" fill="${fill}" ${extra}/>`;
const tile = (x, y, w, h, fill, body) => `<g transform="translate(${x} ${y})">${rect(0, 0, w, h, 22, fill)}${body}</g>`;
const utc = (date) => new Date(`${date}T00:00:00Z`);
const pretty = (date) => `${MONTHS[utc(date).getUTCMonth()]} ${utc(date).getUTCDate()}`;

function stats(days) {
  const months = new Map();
  const weekdays = Array(7).fill(0);
  let run = 0, streak = 0, best = days[0];
  for (const d of days) {
    const [date, count] = d;
    months.set(date.slice(0, 7), (months.get(date.slice(0, 7)) ?? 0) + count);
    weekdays[utc(date).getUTCDay()] += count;
    run = count ? run + 1 : 0;
    streak = Math.max(streak, run);
    if (count > best[1]) best = d;
  }
  return { months: [...months].slice(-12), weekdays, streak, best, active: days.filter((d) => d[1]).length };
}

function board({ total, days, languages, avatar }, c) {
  const s = stats(days);
  const grow = (i) => `class="grow" style="animation-delay:${(i * 0.05).toFixed(2)}s"`;

  const name = (avatar ? `<clipPath id="av"><path d="M528 0H770A22 22 0 0 1 792 22V242A22 22 0 0 1 770 264H528Z"/></clipPath><image href="${avatar}" x="528" y="0" width="264" height="264" clip-path="url(#av)"/>` : '')
    + text(NAME[0], 40, 108, 84, c.ink) + text(NAME[1], 40, 190, 84, c.ink) + text(ROLE, 43, 232, 25, c.sub, { w: 'm' });

  const top = Math.max(1, ...s.months.map((m) => m[1]));
  const year = text(String(total), 28, 112, 104, c.onAcc) + text('contributions in the past year', 32, 148, 23, c.onAcc, { w: 'm' })
    + s.months.map(([, n], i) => { const h = Math.max(4, (n / top) * 76); return rect(32 + i * 27.8, 240 - h, 21, h, 4, c.onAcc, grow(i)); }).join('');

  const first = utc(days[0][0]).getUTCDay();
  let heat = '', month = '', lastX = -99;
  days.forEach(([date, , level], i) => {
    const col = Math.floor((i + first) / 7), row = (i + first) % 7, x = 45 + col * 21;
    heat += rect(x, 58 + row * 21, 17, 17, 4, c.heat[level], level ? `class="pop" style="animation-delay:${(col * 0.02).toFixed(2)}s"` : '');
    if (date.endsWith('-01') && x - lastX > 45 && x < 1120) { month += text(MONTHS[utc(date).getUTCMonth()], x, 42, 20, c.sub, { w: 'm' }); lastX = x; }
  });

  let keys = '', n = 0;
  KEYS.forEach((row, ri) => {
    const raw = row.map((k) => width(k, 25) + (k === HERO_KEY ? 120 : 34));
    const extra = (744 - 10 * (row.length - 1) - raw.reduce((a, b) => a + b, 0)) / row.length;
    let x = 24;
    row.forEach((k, i) => {
      const w = raw[i] + extra, y = 26 + ri * 82, [face, side, ink] = k === HERO_KEY ? c.hero : c.caps[ri];
      keys += rect(x, y + 4, w, 74, 12, side) + `<g class="key" style="animation-delay:${(n++ * 0.35).toFixed(2)}s">${rect(x, y, w, 68, 12, face)}${text(k, x + w / 2, y + 43, 25, ink, { anchor: 'middle' })}</g>`;
      x += w + 10;
    });
  });

  const busiest = s.weekdays.indexOf(Math.max(...s.weekdays)), peak = Math.max(1, s.weekdays[busiest]);
  const week = text(`${DAYS[busiest]}s are busiest`, 28, 46, 26, c.ink)
    + s.weekdays.map((v, i) => { const h = Math.max(5, (v / peak) * 72); return rect(28 + i * 49, 142 - h, 41, h, 6, i === busiest ? c.acc : c.heat[0], grow(i)) + text(DAYS[i].slice(0, 2), 48.5 + i * 49, 166, 18, c.sub, { w: 'm', anchor: 'middle' }); }).join('');

  const sorted = Object.entries(languages).sort((a, b) => b[1] - a[1]);
  const sum = sorted.reduce((a, l) => a + l[1], 0) || 1;
  const shown = sorted.slice(0, 4);
  let lx = 28;
  const langs = shown.map(([, v], i) => { const w = Math.max(6, (v / sum) * 336 - 4); const out = rect(lx, 30, w, 24, 5, LANG_COLORS[i]); lx += w + 4; return out; }).join('')
    + shown.map(([l, v], i) => { const y = 84 + i * 26, p = (v / sum) * 100; return rect(28, y - 13, 14, 14, 4, LANG_COLORS[i]) + text(l, 54, y, 20, c.ink, { w: 'm' }) + text(`${p >= 10 ? Math.round(p) : p.toFixed(1)}%`, 364, y, 20, c.sub, { w: 'm', anchor: 'end' }); }).join('');

  const stat = (value, label) => text(value, 28, 70, 54, c.ink) + text(label, 30, 106, 22, c.sub, { w: 'm' });
  const label = `${NAME.join(' ')}, ${ROLE}. ${total} contributions in the past year. Stack: ${KEYS.flat().join(', ')}.`.replaceAll('&', '&amp;');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 1052" width="1200" height="1052" role="img" aria-label="${label}"><style>
.key{animation:press 9s ease-in-out infinite}@keyframes press{0%,3%,100%{transform:none}1.5%{transform:translateY(5px)}}
.grow{transform-box:fill-box;transform-origin:bottom;animation:grow .7s cubic-bezier(.2,.8,.2,1) backwards}@keyframes grow{from{transform:scaleY(0)}}
.pop{animation:pop .5s ease-out backwards}@keyframes pop{from{opacity:0}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}</style>${[
    tile(0, 0, 792, 264, c.tile, name), tile(808, 0, 392, 264, c.acc, year),
    tile(0, 280, 1200, 228, c.tile, month + heat),
    tile(0, 524, 792, 376, c.tile, keys), tile(808, 524, 392, 180, c.tile, week), tile(808, 720, 392, 180, c.tile, langs),
    tile(0, 916, 389, 136, c.tile, stat(String(s.active), 'active days')), tile(405, 916, 389, 136, c.tile, stat(`${s.streak} days`, 'longest streak')),
    tile(810, 916, 390, 136, c.tile, stat(String(s.best[1]), `best day, ${pretty(s.best[0])}`)),
  ].join('')}</svg>\n`;
}

const fixture = process.argv[2]; // optional JSON file, for drawing without the API
const data = fixture ? JSON.parse(await readFile(fixture, 'utf8')) : await fetchData();
const out = new URL('../assets/', import.meta.url);
await mkdir(out, { recursive: true });
for (const [name, theme] of Object.entries(THEMES)) await writeFile(new URL(`board-${name}.svg`, out), board(data, theme));
console.log(`Drew board: ${data.total} contributions, ${data.days.length} days`);
