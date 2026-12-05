/**
 * build.mjs — Draws the profile README's panels as SVG files.
 *
 *   node scripts/build.mjs           use data/contributions.json as it is
 *   GITHUB_TOKEN=… node scripts/…    fetch the latest contributions first
 *
 * The workflow in .github/workflows/profile.yml runs this every day, so the
 * contribution grid and the numbers stay current without anyone touching it.
 *
 * Output (assets/):
 *   contributions.svg   $ ./contributions.sh   the last year, amber → blue
 *   whoami.svg          $ whoami               ASCII portrait + live stats
 *   route.svg           $ ./route.sh           Lagos 2021 → Turku 2027
 *   stack.svg           $ ./stack.sh           tools with their icons
 *   link-*.svg          one button per link
 *
 * No dependencies: Node 20+ only. Icon paths come from Simple Icons (CC0),
 * copied into scripts/icons.json so the build never needs the network
 * except for the contribution data.
 */

import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = p => readFileSync(join(root, p), 'utf8')
const write = (p, s) => writeFileSync(join(root, p), s)
const profile = JSON.parse(read('scripts/profile.json'))
const icons = JSON.parse(read('scripts/icons.json'))

// ─── Palette: the portfolio's dark theme (abdulwasiu.dev) ─────────────────────
const C = {
  bg: '#11110f', panel: '#161614', line: '#2d2b27', lineStrong: '#3f3c36',
  ink: '#f2efe8', ink2: '#c6c1b6', ink3: '#9d978b', ink4: '#6f6a60',
  amber: '#f0a842', blue: '#7b9cff', green: '#5cc98a',
  empty: '#22211e',
  // Contribution levels go from Lagos amber to Turku blue, like the site's arc.
  levels: ['#5a3f17', '#b07a2a', '#8e86c4', '#7b9cff'],
}
const MONO = "ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace"
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

// ─── Data ─────────────────────────────────────────────────────────────────────

async function fetchContributions(login, token) {
  const query = `query ($login: String!) { user(login: $login) { contributionsCollection {
    contributionCalendar { totalContributions weeks { contributionDays { date contributionCount } } } } } }`
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': login },
    body: JSON.stringify({ query, variables: { login } }),
  })
  const body = await res.json()
  if (!res.ok || body.errors) throw new Error(`GitHub API: ${JSON.stringify(body.errors ?? body)}`)
  const cal = body.data.user.contributionsCollection.contributionCalendar
  return {
    login,
    fetchedAt: new Date().toISOString(),
    total: cal.totalContributions,
    days: cal.weeks.flatMap(w => w.contributionDays).map(d => ({ date: d.date, count: d.contributionCount })),
  }
}

let data = JSON.parse(read('data/contributions.json'))
if (process.env.GITHUB_TOKEN) {
  data = await fetchContributions(profile.login, process.env.GITHUB_TOKEN)
  write('data/contributions.json', JSON.stringify(data, null, 2) + '\n')
}
const days = data.days

function stats() {
  let longest = 0, run = 0
  for (const d of days) { run = d.count > 0 ? run + 1 : 0; longest = Math.max(longest, run) }
  // Current streak: today may still be empty, so start from yesterday in that case.
  let i = days.length - 1
  if (days[i] && days[i].count === 0) i--
  let current = 0
  for (; i >= 0 && days[i].count > 0; i--) current++
  const active = days.filter(d => d.count > 0)
  const best = days.reduce((a, d) => (d.count > a.count ? d : a), { count: 0, date: '' })
  const total = days.reduce((s, d) => s + d.count, 0)
  const months = new Map()
  for (const d of days) {
    const k = d.date.slice(0, 7)
    months.set(k, (months.get(k) ?? 0) + d.count)
  }
  const monthly = [...months.entries()].slice(-12)
  return { longest, current, total, active: active.length, best, avg: active.length ? total / active.length : 0, monthly }
}
const S = stats()

const fmtDate = iso => {
  if (!iso) return '—'
  const d = new Date(iso + 'T00:00:00Z')
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
}
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// ─── Shared frame: a terminal window with a prompt ────────────────────────────

const STYLE = `
  <style>
    .t { font-family: ${MONO}; }
    .prompt { fill: ${C.ink3}; font-size: 13px; }
    .prompt b { fill: ${C.ink}; font-weight: 600; }
    .cursor { animation: blink 1.1s steps(1) 4; }
    @keyframes blink { 50% { opacity: 0; } }
    @keyframes rise { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
    @keyframes draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
    @keyframes fade { from { opacity: 0; } to { opacity: 1; } }
    @keyframes grow { from { transform: scaleY(0); } to { transform: scaleY(1); } }
    @media (prefers-reduced-motion: reduce) { * { animation: none !important; } }
  </style>`

function frame({ width, height, command, body, label }) {
  const promptX = 24
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(label)}">
  <title>${esc(label)}</title>${STYLE}
  <rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="14" fill="${C.bg}" stroke="${C.line}"/>
  <g transform="translate(20 22)">
    <circle r="5" fill="#ff5f57"/><circle cx="16" r="5" fill="#febc2e"/><circle cx="32" r="5" fill="#28c840"/>
  </g>
  <text class="t" x="${width - 22}" y="26" text-anchor="end" font-size="11" fill="${C.ink4}">${esc(profile.login.toLowerCase())} / README.md</text>
  <text class="t prompt" x="${promptX}" y="58">${esc(profile.host)} <tspan fill="${C.amber}">~</tspan> $ <tspan fill="${C.ink}" font-weight="600">${esc(command)}</tspan><tspan class="cursor" fill="${C.blue}"> ▍</tspan></text>
  ${body}
</svg>
`
}

// ─── 1. Contributions ─────────────────────────────────────────────────────────

function contributionsSvg() {
  const width = 900, cell = 12, gap = 3, step = cell + gap
  const left = 58, top = 96
  // Pad the first week so rows line up with weekdays (Sunday = row 0, like GitHub).
  const first = new Date(days[0].date + 'T00:00:00Z').getUTCDay()
  const slots = [...Array(first).fill(null), ...days]
  const weeks = Math.ceil(slots.length / 7)
  const max = Math.max(1, ...days.map(d => d.count))
  const level = c => (c === 0 ? -1 : Math.min(3, Math.floor((c / max) * 4 - 1e-9)))
  let cells = '', monthsTxt = '', lastMonth = -1, lastLabelWeek = -9
  // The first month is usually partial: only label it if it has 3+ weeks.
  // (a first label on week 0 is skipped when the next month starts within 3 weeks)
  const firstFull = slots.findIndex(d => d && d.date.endsWith('-01'))
  const skipFirst = firstFull > 0 && Math.floor(firstFull / 7) < 3
  slots.forEach((d, i) => {
    if (!d) return
    const w = Math.floor(i / 7), r = i % 7
    const lv = level(d.count)
    const fill = lv < 0 ? C.empty : C.levels[lv]
    // Each column fades in a little after the one before it: the year "loads".
    cells += `<rect x="${left + w * step}" y="${top + r * step}" width="${cell}" height="${cell}" rx="2.5" fill="${fill}" style="animation:fade .4s ease-out ${(w * 0.012).toFixed(3)}s both"><title>${d.count} on ${d.date}</title></rect>`
    const m = new Date(d.date + 'T00:00:00Z').getUTCMonth()
    if (r === 0 && m !== lastMonth && w < weeks - 1) {
      // A partial first month would sit on top of the next label: skip it.
      if (w - lastLabelWeek >= 3 && !(skipFirst && w === 0)) {
        monthsTxt += `<text x="${left + w * step}" y="${top - 10}" font-size="11" fill="${C.ink3}">${MONTHS[m]}</text>`
        lastLabelWeek = w
      }
      lastMonth = m
    }
  })
  const dayLabels = [['Mon', 1], ['Wed', 3], ['Fri', 5]]
    .map(([t, r]) => `<text x="${left - 10}" y="${top + r * step + 10}" font-size="11" fill="${C.ink3}" text-anchor="end">${t}</text>`).join('')
  const gridBottom = top + 7 * step
  const legend = ['less', ...C.levels.map((c, i) => i), 'more']
  let lx = width - 24 - 170
  const legendSvg = `<g font-size="11" fill="${C.ink3}">
    <text x="${lx}" y="${gridBottom + 24}">less</text>
    ${[C.empty, ...C.levels].map((c, i) => `<rect x="${lx + 34 + i * 16}" y="${gridBottom + 14}" width="12" height="12" rx="2.5" fill="${c}"/>`).join('')}
    <text x="${lx + 34 + 5 * 16 + 4}" y="${gridBottom + 24}">more</text></g>`
  void legend
  const updated = (data.fetchedAt ?? '').slice(0, 10)
  const body = `<g class="t">${monthsTxt}${dayLabels}${cells}
    <text x="${left}" y="${gridBottom + 24}" font-size="12" fill="${C.ink2}"><tspan fill="${C.ink}" font-weight="600">${S.total.toLocaleString('en-US')}</tspan> contributions in the last year<tspan fill="${C.ink4}">  ·  updated ${updated}</tspan></text>
    ${legendSvg}</g>`
  return frame({ width, height: gridBottom + 44, command: './contributions.sh', body, label: `${S.total} GitHub contributions in the last year` })
}

// ─── 2. whoami: ASCII portrait + stats ────────────────────────────────────────

function whoamiSvg() {
  const width = 900, height = 580
  const lines = read('assets/portrait.txt').split('\n')
  const fs = 6.6, lh = 7.6
  const portraitTop = 76 + ((height - 98 - 26) - lines.length * lh) / 2 + 8
  const cols = Math.max(...lines.map(l => l.length))
  const portraitX = 22 + ((600 - 64 - 40) - cols * fs * 0.6) / 2
  const portrait = lines.map((l, i) =>
    `<text x="${portraitX.toFixed(1)}" y="${(portraitTop + i * lh).toFixed(2)}" xml:space="preserve" style="animation:fade .35s ease-out ${(i * 0.018).toFixed(3)}s both">${esc(l)}</text>`).join('')
  const panelX = 600 - 64, panelW = width - panelX - 24
  const tiles = [
    ['current streak', `${S.current}`, 'days'],
    ['longest streak', `${S.longest}`, 'days'],
    ['contributions', S.total.toLocaleString('en-US'), 'last 12 months'],
    ['active days', `${S.active}`, `of ${days.length}`],
    ['best day', `${S.best.count}`, fmtDate(S.best.date)],
    ['avg / active day', S.avg.toFixed(1), 'contributions'],
  ]
  const tw = (panelW - 12) / 2, th = 62
  const tilesSvg = tiles.map(([k, v, sub], i) => {
    const x = panelX + (i % 2) * (tw + 12), y = 84 + Math.floor(i / 2) * (th + 10)
    const accent = i === 0 ? C.green : i === 4 ? C.amber : C.ink
    return `<g style="animation:rise .45s cubic-bezier(.23,1,.32,1) ${(0.25 + i * 0.07).toFixed(2)}s both">
      <rect x="${x}" y="${y}" width="${tw}" height="${th}" rx="8" fill="${C.panel}" stroke="${C.line}"/>
      <text x="${x + 12}" y="${y + 19}" font-size="10.5" fill="${C.ink3}">$ ${esc(k)}</text>
      <text x="${x + 12}" y="${y + 45}" font-size="22" font-weight="700" fill="${accent}">${esc(v)}<tspan font-size="10.5" font-weight="400" fill="${C.ink4}">  ${esc(sub)}</tspan></text></g>`
  }).join('')
  // Bars: contributions per month, last 12 months.
  const chartY = 84 + 3 * (th + 10) + 4, chartH = height - 22 - (84 + 3 * (th + 10) + 4)
  const maxM = Math.max(1, ...S.monthly.map(([, v]) => v))
  const bw = (panelW - 24) / S.monthly.length
  const bars = S.monthly.map(([k, v], i) => {
    const h = Math.max(2, (v / maxM) * (chartH - 56))
    const x = panelX + 12 + i * bw + 2, y = chartY + chartH - 22 - h
    const t = S.monthly.length > 1 ? i / (S.monthly.length - 1) : 1
    const fill = t < 0.5 ? C.amber : C.blue
    return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${(bw - 5).toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="${fill}" opacity="${(0.55 + 0.45 * (v / maxM)).toFixed(2)}" style="transform-origin:${(x + bw / 2).toFixed(1)}px ${chartY + chartH - 22}px;transform-box:view-box;animation:grow .6s cubic-bezier(.23,1,.32,1) ${(0.7 + i * 0.04).toFixed(2)}s both"><title>${v} in ${k}</title></rect>
      <text x="${(x + (bw - 5) / 2).toFixed(1)}" y="${chartY + chartH - 8}" font-size="9.5" fill="${C.ink4}" text-anchor="middle">${MONTHS[Number(k.slice(5)) - 1][0]}</text>`
  }).join('')
  const peak = S.monthly.reduce((a, m) => (m[1] > a[1] ? m : a), ['', 0])
  const chart = `<rect x="${panelX}" y="${chartY}" width="${panelW}" height="${chartH}" rx="8" fill="${C.panel}" stroke="${C.line}"/>
    <text x="${panelX + 12}" y="${chartY + 19}" font-size="10.5" fill="${C.ink3}">$ contributions / month<tspan fill="${C.ink4}">   peak ${peak[1]} · ${peak[0] ? MONTHS[Number(peak[0].slice(5)) - 1] : ''}</tspan></text>${bars}`
  const body = `<g class="t">
    <rect x="22" y="76" width="${panelX - 40}" height="${height - 98}" rx="10" fill="${C.panel}" stroke="${C.line}"/>
    <g font-size="${fs}" fill="${C.ink2}" letter-spacing="0">${portrait}</g>
    <text x="34" y="${height - 32}" font-size="10.5" fill="${C.ink4}">abdullahi (olamilekan) abdulwasiu · turku, finland</text>
    ${tilesSvg}${chart}</g>`
  return frame({ width, height, command: 'whoami', body, label: `Abdullahi Abdulwasiu: current streak ${S.current} days, longest ${S.longest}, ${S.total} contributions in the last year` })
}

// ─── 3. route: Lagos → Turku ──────────────────────────────────────────────────

function routeSvg() {
  const width = 900, height = 214
  const stops = profile.journey
  const x0 = 130, x1 = width - 130, y = 128
  const gap = (x1 - x0) / (stops.length - 1)
  const stopsSvg = stops.map((s, i) => {
    const x = x0 + i * gap
    const t = i / (stops.length - 1)
    const col = t < 0.5 ? C.amber : C.blue
    const last = i === stops.length - 1
    const d = (0.3 + t * 1.4).toFixed(2)
    return `<g style="animation:rise .5s cubic-bezier(.23,1,.32,1) ${d}s both">
      <circle cx="${x}" cy="${y}" r="6" fill="${last ? C.bg : col}" stroke="${col}" stroke-width="2" ${last ? 'stroke-dasharray="3 3"' : ''}/>
      <text x="${x}" y="${y - 42}" text-anchor="middle" font-size="11" fill="${C.ink4}">${esc(s.year)}</text>
      <text x="${x}" y="${y - 22}" text-anchor="middle" font-size="14" font-weight="700" fill="${C.ink}">${esc(s.place)}</text>
      <text x="${x}" y="${y + 28}" text-anchor="middle" font-size="11" fill="${C.ink3}">${s.text.split('|').map((t, k) => `<tspan x="${x}" dy="${k ? 15 : 0}">${esc(t)}</tspan>`).join('')}</text></g>`
  }).join('')
  const body = `<defs><linearGradient id="arc" x1="${x0}" x2="${x1}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${C.amber}"/><stop offset="1" stop-color="${C.blue}"/></linearGradient></defs>
    <g class="t">
      <path d="M${x0} ${y} H${x1 - gap}" stroke="url(#arc)" stroke-width="2" fill="none" pathLength="1" stroke-dasharray="1" style="animation:draw 1.8s cubic-bezier(.23,1,.32,1) .2s both"/>
      <path d="M${x1 - gap} ${y} H${x1}" stroke="${C.blue}" stroke-width="2" stroke-dasharray="4 5" fill="none" opacity=".7"/>
      ${stopsSvg}
      <text x="${width - 24}" y="${height - 16}" text-anchor="end" font-size="10.5" fill="${C.ink4}">≈ 6,200 km · in transit</text></g>`
  return frame({ width, height, command: './route.sh --from lagos --to turku', body, label: 'Route: Lagos 2021, Turku 2024, theFIRMA 2025, Turku 2026, next: 2027' })
}

// ─── 4. stack ─────────────────────────────────────────────────────────────────

function luminance(hex) {
  const n = parseInt(hex, 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
}
// Simple Icons doesn't carry AWS marks, so Lambda gets a plain λ.
function iconSvg(slug, x, y, size) {
  if (slug === 'lambda') return `<text x="${x + size / 2}" y="${y + size * 0.86}" text-anchor="middle" font-size="${size * 1.05}" font-weight="700" fill="#ff9900" font-family="Georgia, serif">λ</text>`
  const ic = icons[slug]
  if (!ic) return ''
  // Brand colours too dark for the dark card are lifted to the ink colour.
  const fill = luminance(ic.hex) < 0.28 ? C.ink : `#${ic.hex}`
  return `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 24 24"><path fill="${fill}" d="${ic.path}"/></svg>`
}

function stackSvg() {
  const width = 900
  const charW = 7.0 // ~0.6em at 12px, close enough for every monospace font
  let y = 92, rows = ''
  profile.stack.forEach((group, gi) => {
    rows += `<text x="24" y="${y + 17}" font-size="11.5" fill="${C.amber}">${esc(group.group)}/</text>`
    let x = 186, rowY = y
    group.items.forEach(([slug, name, level], ii) => {
      const hasIcon = slug && (icons[slug] || slug === 'lambda')
      const w = (hasIcon ? 34 : 14) + name.length * charW + 14
      if (x + w > width - 24) { x = 186; rowY += 36 }
      const learning = level === 'learning'
      const delay = (0.15 + gi * 0.12 + ii * 0.03).toFixed(2)
      rows += `<g style="animation:rise .4s cubic-bezier(.23,1,.32,1) ${delay}s both">
        <rect x="${x}" y="${rowY}" width="${w}" height="26" rx="13" fill="${learning ? 'none' : C.panel}" stroke="${learning ? C.lineStrong : C.line}" ${learning ? 'stroke-dasharray="4 3"' : ''}/>
        ${hasIcon ? iconSvg(slug, x + 10, rowY + 5, 16) : ''}
        <text x="${x + (hasIcon ? 32 : 13)}" y="${rowY + 17.5}" font-size="12" fill="${learning ? C.ink3 : C.ink}">${esc(name)}</text></g>`
      x += w + 8
    })
    y = rowY + 46
  })
  const height = y + 30
  const legend = `<g font-size="10.5" fill="${C.ink3}">
    <rect x="24" y="${height - 32}" width="22" height="12" rx="6" fill="${C.panel}" stroke="${C.line}"/><text x="52" y="${height - 22}">shipped in a project or internship</text>
    <rect x="290" y="${height - 32}" width="22" height="12" rx="6" fill="none" stroke="${C.lineStrong}" stroke-dasharray="4 3"/><text x="318" y="${height - 22}">learning</text></g>`
  return frame({ width, height, command: './stack.sh --by-depth', body: `<g class="t">${rows}${legend}</g>`, label: 'Tech stack: ' + profile.stack.flatMap(g => g.items.map(i => i[1])).join(', ') })
}

// ─── 5. link buttons ──────────────────────────────────────────────────────────

function linkSvg(link) {
  const charW = 7.2
  const text = `${link.kind} → ${link.label}`
  const width = Math.round(28 + text.length * charW + 16), height = 34
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(link.label)}">
  <title>${esc(link.label)}</title>
  <rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="9" fill="${C.bg}" stroke="${C.line}"/>
  <circle cx="16" cy="17" r="4" fill="${link.id === 'portfolio' ? C.amber : C.blue}"/>
  <text x="28" y="21.5" font-family="${MONO}" font-size="12" fill="${C.ink3}">${esc(link.kind)} <tspan fill="${C.ink4}">→</tspan> <tspan fill="${C.ink}" font-weight="600">${esc(link.label)}</tspan></text>
</svg>
`
}

write('assets/contributions.svg', contributionsSvg())
write('assets/whoami.svg', whoamiSvg())
write('assets/route.svg', routeSvg())
write('assets/stack.svg', stackSvg())
for (const l of profile.links) write(`assets/link-${l.id}.svg`, linkSvg(l))
console.log(`built: ${S.total} contributions · streak ${S.current}/${S.longest} · ${S.active} active days · best ${S.best.count} on ${S.best.date}`)
