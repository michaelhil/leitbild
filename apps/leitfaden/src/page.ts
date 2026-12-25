// The page that plays a piece. It holds no rule of its own: what is shown comes from `course.ts`, and this file draws it and hands back what
// somebody pressed and where the film stands.
import { course, lengthOf, placeIn, type View } from './course.ts'
import { chapterAt, type Film } from './film.ts'
import { arrange, type Piece, read, type Shown } from './form.ts'

const WORDS_ = {
  en: { play: 'Play', pause: 'Pause', place: 'Place in the film', sound: 'Sound', soundOff: 'Sound is off', full: 'Fill the screen', small: 'Leave the full screen', words: 'What is said', goOn: 'Go on', back: 'Back', backFilm: 'Go on with the film', again: 'Once more', end: 'That was all.', also: 'Also here', steps: 'Steps', tab: 'opens in a new tab', opened: 'This opened in a new tab', openTab: 'Open', right: 'Right.', wrong: 'Not that one.', done: 'done', seen: 'seen', notDone: 'not done', nothing: 'There is nothing at this address.', nothingSay: 'Perhaps a letter is missing. The address is best copied as a whole.', noNet: 'The piece does not load.', noNetSay: 'Is the connection still there?', broken: 'This cannot be played.', root: 'Films and tutorials, each under a link of its own.', film: 'The film does not load. Is the connection still there?', retry: 'Try again', of: 'of' },
  nb: { play: 'Spill av', pause: 'Pause', place: 'Sted i filmen', sound: 'Lyd', soundOff: 'Lyden er av', full: 'Fyll skjermen', small: 'Ut av fullskjerm', words: 'Det som blir sagt', goOn: 'Gå videre', back: 'Tilbake', backFilm: 'Fortsett filmen', again: 'En gang til', end: 'Det var alt.', also: 'Også her', steps: 'Steg', tab: 'åpnes i en ny fane', opened: 'Dette ble åpnet i en ny fane', openTab: 'Åpne', right: 'Riktig.', wrong: 'Ikke den.', done: 'gjort', seen: 'sett', notDone: 'ikke gjort', nothing: 'Det er ingenting på denne adressen.', nothingSay: 'Kanskje mangler det en bokstav. Kopier helst hele adressen.', noNet: 'Innholdet lastes ikke.', noNetSay: 'Er du fortsatt på nett?', broken: 'Dette kan ikke spilles.', root: 'Filmer og veiledninger, hver med sin egen lenke.', film: 'Filmen lastes ikke. Er du fortsatt på nett?', retry: 'Prøv igjen', of: 'av' },
} as const
let say: Record<keyof typeof WORDS_.en, string> = WORDS_.en

type Child = Node | string | false | undefined
const there = (children: Child[]): (Node | string)[] => children.filter((c): c is Node | string => c !== undefined && c !== false)
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, set: Record<string, unknown> = {}, ...children: Child[]): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag)
  for (const [k, v] of Object.entries(set)) { if (v === undefined || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v as EventListener); else if (k === 'class') e.className = String(v); else e.setAttribute(k, v === true ? '' : String(v)) }
  e.append(...there(children)); return e
}
const ICONS = { play: 'M8 5v14l11-7z', pause: 'M6 5h4v14H6zM14 5h4v14h-4z', sound: 'M4 9v6h4l5 4V5L8 9zM16 8.500a5 5 0 0 1 0 7M18.500 6a8.500 8.500 0 0 1 0 12', mute: 'M4 9v6h4l5 4V5L8 9zM16.500 9.500l5 5M21.500 9.500l-5 5', full: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5', small: 'M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5', out: 'M8 6h10v10M18 6L6 18', info: 'M12 11v6M12 7.200v.2', back: 'M10 6l-6 6 6 6M4 12h16', tick: 'M5 12.500l4.500 4.500L19 7.500' }
const icon = (name: keyof typeof ICONS): SVGSVGElement => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.classList.add('icon'); if (name === 'play' || name === 'pause') s.classList.add('solid'); p.setAttribute('d', ICONS[name]); s.append(p); return s
}
const link = (href: string, cls: string, ...children: Child[]) => el('a', { href, class: cls, target: '_blank', rel: 'noopener noreferrer' }, ...children)
const host = (url: string) => new URL(url).host

/** A text with **bold**, *italic*, [links](https://...) and lists, as elements. Nothing in it is ever read as HTML. */
const written = (text: string): Node[] => {
  const inline = (line: string): Node[] => {
    const out: Node[] = []; let rest = line
    for (;;) {
      const m = /\*\*([^*]+)\*\*|\*([^*\s][^*]*)\*|\[([^\]]+)\]\((https:[^)\s]+)\)/.exec(rest)
      if (!m) { out.push(document.createTextNode(rest)); return out }
      out.push(document.createTextNode(rest.slice(0, m.index)), m[1] ? el('strong', {}, m[1]) : m[2] ? el('em', {}, m[2]) : link(m[4]!, 'inline', m[3]!, icon('out')))
      rest = rest.slice(m.index + m[0].length)
    }
  }
  return text.trim().split(/\n{2,}/).flatMap((block): Node[] => {
    const lines = block.split('\n'), out: Node[] = []; let list: HTMLUListElement | undefined
    for (const l of lines) { const item = /^\s*[-*] (.*)/.exec(l); if (item) { if (!list) out.push(list = el('ul')); list.append(el('li', {}, ...inline(item[1]!))) } else { list = undefined; out.push(el('p', {}, ...inline(l))) } }
    return out
  })
}
const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`

interface Stored { readonly arranged: unknown; readonly films: Record<string, Film>; readonly files: Record<string, string>; readonly version: number }
const root = document.querySelector<HTMLElement>('#page')!
const message = (title: string, text: string, again = false) => { document.title = title; root.replaceChildren(el('main', { class: 'message' }, el('h1', {}, title), el('p', {}, text), again && el('button', { type: 'button', class: 'go', onclick: () => location.reload() }, say.retry))) }

const play = (piece: Piece, stored: Stored, guide: string | undefined) => {
  const c = course(piece, Math.random, guide)
  const areas = new Map<string, HTMLElement>(), stage = el('main', { class: 'stage' }), phone = matchMedia('(max-width: 760px)')
  document.title = piece.label; document.documentElement.lang = piece.language
  root.replaceChildren(el('header', { class: 'top' }, el('span', { class: 'name' }, piece.label)), stage)

  // The film: one element for the whole visit, so that it never loads twice.
  const video = el('video', { playsinline: true, preload: 'metadata', disablepictureinpicture: true }), labels = el('div', { class: 'labels' })
  const start = el('button', { class: 'begin', type: 'button', 'aria-label': say.play }, icon('play')), picture = el('div', { class: 'picture' }, video, start), screen = el('div', { class: 'screen' }, picture, labels)
  const toggle = el('button', { type: 'button', class: 'tool' }), sound = el('button', { type: 'button', class: 'tool' }), full = el('button', { type: 'button', class: 'tool' })
  const range = el('input', { type: 'range', min: 0, step: 0.1, 'aria-label': say.place }), ticks = el('div', { class: 'ticks', 'aria-hidden': 'true' }), time = el('span', { class: 'time' })
  const chapters = el('nav', { class: 'chapters' }), lines = el('ol'), spoken = el('details', { class: 'spoken' }, el('summary', {}, say.words), lines), trouble = el('p', { class: 'trouble', role: 'alert', hidden: true })
  const player = el('section', { class: 'player' }, screen, el('div', { class: 'bar' }, toggle, el('div', { class: 'slider' }, ticks, range), time, sound, full), trouble, chapters, spoken)

  let applied = -1, part = '', busy = false, dragging = false, playedSpans: unknown, drawn = { frame: '', card: '', menu: '', labels: '' }, wasStep = '', stood: HTMLElement | undefined
  const tick = (t: number) => { if (busy || dragging) return; c.tick(t); draw() }
  const each = () => { if ('requestVideoFrameCallback' in video) video.requestVideoFrameCallback((_, m) => { if (!video.paused) tick(m.mediaTime); each() }) }
  each()
  video.addEventListener('timeupdate', () => { if (!('requestVideoFrameCallback' in video) || document.hidden) tick(video.currentTime) })
  video.addEventListener('ended', () => { const f = c.view().film; if (f) tick(f.state.spans[f.state.i]!.to) })
  video.addEventListener('seeked', () => { busy = false })
  video.addEventListener('click', () => { if (c.view().started) toggled(); else began() })
  video.addEventListener('pause', () => { if (!busy && !video.ended && c.view().film?.state.playing) { c.play(false); draw() } })
  video.addEventListener('error', () => { trouble.replaceChildren(say.film + ' ', el('button', { type: 'button', class: 'plain', onclick: () => { trouble.hidden = true; part = ''; applied = -1; draw() } }, say.retry)); trouble.hidden = false })
  video.addEventListener('loadeddata', () => { trouble.hidden = true })

  const began = () => { c.start(); draw() }
  const toggled = () => { const f = c.view().film?.state; if (!f) return; if (!c.view().started) { began(); return } if (c.view().ended) { c.again(); draw(); return } if (!f.playing && placeIn(f) >= lengthOf(f) - 0.15) c.seek(0); c.play(!f.playing); draw() }
  const jump = (place: number) => { c.start(); c.seek(place); c.play(true); draw() }
  const filled = () => document.fullscreenElement === player || player.classList.contains('filled')
  const unfill = () => { player.classList.remove('filled'); if (document.fullscreenElement) void document.exitFullscreen() }
  const fill = () => { if (filled()) unfill(); else if (player.requestFullscreen) player.requestFullscreen().catch(() => { player.classList.add('filled'); draw() }); else player.classList.add('filled'); draw() }
  start.addEventListener('click', began); toggle.addEventListener('click', toggled); full.addEventListener('click', fill)
  sound.addEventListener('click', () => { video.muted = !video.muted; draw() }); document.addEventListener('fullscreenchange', () => draw())
  range.addEventListener('input', () => { dragging = true; c.start(); c.seek(Number(range.value)); draw() })
  range.addEventListener('change', () => { dragging = false; draw() })
  // A drag that is broken off sends no `change`.
  for (const e of ['pointerup', 'pointercancel', 'blur']) range.addEventListener(e, () => { if (dragging) { dragging = false; draw() } })
  document.addEventListener('keydown', e => {
    const on = e.target as HTMLElement, f = c.view().film?.state
    if (e.ctrlKey || e.altKey || e.metaKey || on.closest('summary, a')) return
    if (e.key === 'Escape' && player.classList.contains('filled')) unfill()
    else if (!f) return
    else if (e.key === 'k' || (e.key === ' ' && !on.closest('button'))) toggled()
    else if (e.key === 'ArrowLeft') { c.seek(placeIn(f) - 5); draw() }
    else if (e.key === 'ArrowRight') { c.seek(placeIn(f) + 5); draw() }
    else if (e.key === 'f') fill()
    else if (e.key === 'm') { video.muted = !video.muted; draw() }
    else return
    e.preventDefault()
  })

  const drawFilm = (v: View) => {
    const film = v.film; if (!film) { if (!video.paused) video.pause(); return }
    const { state: f, part: name } = film, record = piece.films[name]!
    if (part !== name) {
      part = name; busy = true; video.poster = record.still; video.replaceChildren(...(record.captionsInPicture ? [] : [el('track', { kind: 'captions', srclang: record.language, src: record.words, default: true })])); video.src = record.file
      player.style.setProperty('--shape', `${record.size[0]} / ${record.size[1]}`); player.style.setProperty('--ratio', String(record.size[0] / record.size[1]))
    }
    if (applied !== f.order && v.started) {
      applied = f.order; const to = f.spans[f.i]!.to, t = f.t >= to ? to - 0.05 : f.t
      if (Math.abs(video.currentTime - t) > 0.02 || video.readyState < 1) { busy = true; const go = () => { video.currentTime = t }; if (video.readyState >= 1) go(); else video.addEventListener('loadedmetadata', go, { once: true }) } else busy = false
    }
    if (v.started && f.playing && !dragging) { if (video.paused) video.play().catch((e: Error) => { if (e.name === 'NotAllowedError') { c.play(false); draw() } }) } else if (!video.paused) video.pause()

    const length = lengthOf(f), place = placeIn(f), now = chapterAt(record, f.t)
    if (playedSpans !== f.spans) {
      playedSpans = f.spans; range.max = String(length)
      const marks = record.chapters.flatMap(ch => { let before = 0; for (const s of f.spans) { if (s.part === name && ch.at >= s.from - 0.01 && ch.at < s.to - 0.01) return [{ ...ch, place: before + ch.at - s.from }]; before += s.to - s.from } return [] }).sort((a, b) => a.place - b.place)
      ticks.replaceChildren(...marks.filter(m => m.place > 0.5).map(m => { const i = el('i'); i.style.left = `${m.place / length * 100}%`; return i }))
      chapters.replaceChildren(...(marks.length > 1 ? marks.map(m => el('button', { type: 'button', 'data-chapter': m.id, onclick: () => jump(m.place + 0.02) }, m.label)) : []))
      lines.replaceChildren(...record.lines.flatMap(l => { let before = 0; for (const s of f.spans) { if (s.part === name && l.at >= s.from - 0.05 && l.at < s.to) { const p = before + l.at - s.from; return [el('li', {}, el('button', { type: 'button', onclick: () => jump(p) }, el('span', { class: 'when' }, clock(p)), l.say))] } before += s.to - s.from } return [] }))
      spoken.hidden = !lines.childElementCount
    }
    if (!dragging) range.value = String(place)
    range.style.setProperty('--gone', `${length ? place / length * 100 : 0}%`); range.setAttribute('aria-valuetext', `${clock(place)} ${say.of} ${clock(length)}${now ? `, ${now.label}` : ''}`)
    const shown = `${clock(place)} / ${clock(length)}`; if (time.textContent !== shown) time.textContent = shown
    for (const b of chapters.children) { const on = b.getAttribute('data-chapter') === now?.id && v.started; if (on !== b.classList.contains('now')) { b.classList.toggle('now', on); if (on) (b as HTMLElement).parentElement!.scrollTo({ left: (b as HTMLElement).offsetLeft - 40, behavior: 'smooth' }) } }
    const frame = JSON.stringify([f.playing, video.muted, filled(), v.started])
    if (frame !== drawn.frame) {
      drawn.frame = frame; const tool = (b: HTMLElement, i: keyof typeof ICONS, label: string) => { b.replaceChildren(icon(i)); b.setAttribute('aria-label', label); b.title = label }
      tool(toggle, f.playing && v.started ? 'pause' : 'play', f.playing && v.started ? say.pause : say.play); tool(sound, video.muted ? 'mute' : 'sound', video.muted ? say.soundOff : say.sound); tool(full, filled() ? 'small' : 'full', filled() ? say.small : say.full)
      start.hidden = v.started; picture.classList.toggle('still', !v.started)
    }
  }
  const drawLabels = (v: View) => {
    const mine = v.started ? v.labels : [], at = `${v.guide}/${v.menu.find(m => m.now)?.step}/`, key = JSON.stringify([at, mine]); labels.classList.toggle('kept', !!piece.guides.find(g => g.id === v.guide)!.steps[v.menu.find(m => m.now)?.step ?? 0]!.answers.some(a => a.while && a.text !== undefined))
    if (key === drawn.labels) return
    drawn.labels = key
    const old = new Map([...labels.children].map(e => [e.getAttribute('data-answer'), e]))
    labels.replaceChildren(...mine.map(l => {
      const kept = old.get(at + l.answer); if (kept) return kept
      const e = !l.button ? el('span', { class: 'label words' }, l.text) : l.opens ? link(l.opens, 'label', icon('out'), el('span', {}, l.text, el('small', {}, host(l.opens)))) : el('button', { type: 'button', class: 'label' }, icon('info'), l.text)
      if (l.button) e.addEventListener('click', () => { c.press(l.answer); draw() })
      e.setAttribute('data-answer', at + l.answer); if (l.at) { e.classList.add('placed'); e.style.left = `${l.at[0] * 100}%`; e.style.top = `${l.at[1] * 100}%` } return e
    }))
  }
  const thing = (s: Exclude<Shown, { kind: 'film' }>): HTMLElement => {
    if (s.kind === 'picture') return el('img', { src: stored.files[s.file] ?? '', alt: s.label })
    if (!s.inside) return el('div', { class: 'away' }, link(s.url, 'big', icon('out'), say.openTab), el('small', {}, `${host(s.url)}, ${say.tab}`))
    return el('div', { class: 'inside' }, link(s.url, 'where', host(s.url), icon('out')), el('iframe', { src: s.url, title: host(s.url), referrerpolicy: 'no-referrer', sandbox: 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox' }))
  }
  const drawCard = (v: View, card: HTMLElement) => {
    const { film: _, labels: __, shows: ___, menu: ____, ...rest } = v, key = JSON.stringify([rest, !!v.film]); if (key === drawn.card) return
    drawn.card = key
    const next = (text: string, f: () => void, cls = 'go') => el('button', { type: 'button', class: cls, onclick: () => { f(); draw() } }, text)
    // Three parts that stay, so that what is said to an answer is read out by a screen reader, and the keyboard keeps its place.
    if (!card.firstChild) card.append(el('div'), el('div', { class: 'remarks', 'aria-live': 'polite' }), el('div'))
    const [body, remarks, foot] = [...card.children] as [HTMLElement, HTMLElement, HTMLElement], here = card.contains(document.activeElement)
    const fill = (box: HTMLElement, ...children: Child[]) => box.replaceChildren(...there(children))
    if (v.ended) {
      fill(body, el('h1', {}, say.end)); fill(remarks, ...v.remarks.flatMap(written)); fill(foot, el('div', { class: 'choices' }, next(say.again, () => { c.start(); c.again() }), ...v.others.map(o => next(o.label, () => c.open(o.guide), 'choice'))))
    } else {
      fill(body, el('h1', {}, v.label), ...(v.say ? written(v.say) : []), v.buttons.length > 0 && el('div', { class: 'choices' }, ...v.buttons.map(b => {
        const e = b.opens ? link(b.opens, 'choice', icon('out'), b.text, el('small', {}, host(b.opens))) : el('button', { type: 'button', class: `choice ${b.state}`, disabled: b.state === 'wrong' || (v.goOn && b.state !== 'right' && v.verdict !== undefined) }, b.state === 'right' && icon('tick'), b.text)
        e.addEventListener('click', () => { c.start(); c.press(b.answer); draw() }); return e
      })))
      fill(remarks, v.verdict && el('strong', { class: v.verdict }, v.verdict === 'right' ? say.right : say.wrong), ...v.remarks.flatMap(written), v.opened !== undefined && el('p', {}, `${say.opened}: `, link(v.opened, 'inline', host(v.opened), icon('out'))))
      fill(foot, (v.goOn || v.aside) && next(v.resumes ? say.backFilm : v.aside ? say.back : say.goOn, () => { c.start(); c.goOn() }))
    }
    if (here && !card.contains(document.activeElement)) card.focus({ preventScroll: true })
  }
  const drawMenu = (v: View, menu: HTMLElement) => {
    const key = JSON.stringify([v.menu, v.others]); if (key === drawn.menu) return
    drawn.menu = key
    const word = { done: say.done, seen: say.seen, 'not done': say.notDone }
    menu.replaceChildren(el('ol', { 'aria-label': say.steps }, ...v.menu.map(m => el('li', { class: `${m.now ? 'now' : ''} ${m.ended ? m.ended.replace(' ', '-') : ''}` }, el('button', { type: 'button', 'aria-current': m.now ? 'step' : undefined, onclick: () => { c.start(); c.to(m.step); draw() } }, el('span', { class: 'mark' }, m.ended && m.ended !== 'not done' ? icon('tick') : String(m.step + 1)), m.label, m.ended && el('span', { class: 'hidden' }, ` (${word[m.ended]})`))))),
      ...(v.others.length ? [el('p', { class: 'also' }, say.also), ...v.others.map(o => el('button', { type: 'button', class: 'other', onclick: () => { c.start(); c.open(o.guide); draw() } }, o.label))] : []))
  }
  /** The areas. Each is made once per guide and stays; only the rows and columns around them change. */
  let made = ''
  const drawAreas = (v: View) => {
    const layout = piece.guides.find(g => g.id === v.guide)!.layout
    if (made !== v.guide) {
      made = v.guide; areas.clear(); drawn = { ...drawn, card: '', menu: '' }
      for (const a of new Set(layout.flat())) areas.set(a, el(a === 'menu' ? 'nav' : 'section', { class: `area ${a === 'menu' || a === 'card' ? a : 'things'}`, 'data-area': a, tabindex: a === 'card' ? -1 : undefined }))
      stage.replaceChildren(...areas.values()); stood = undefined
    }
    const filled_ = new Set(['card', 'menu', ...v.shows.map(s => s.area), ...(v.film ? [v.film.area] : [])].filter(a => areas.has(a)))
    const rows = phone.matches ? [...[...areas.keys()].filter(a => a !== 'card' && a !== 'menu' && filled_.has(a)), 'card', 'menu'].filter(a => filled_.has(a)).map(a => [a]) : arrange(layout, filled_)
    const template = rows.map(r => `"${r.join(' ')}"`).join(' '); if (stage.style.gridTemplateAreas !== template) { stage.style.gridTemplateAreas = template; stage.style.gridTemplateColumns = `repeat(${rows[0]!.length}, minmax(0, 1fr))` }
    for (const [a, e] of areas) {
      e.hidden = !filled_.has(a); e.style.gridArea = a
      if (a === 'card') drawCard(v, e); else if (a === 'menu') drawMenu(v, e)
      else {
        const mine = v.shows.filter(s => s.area === a), key = JSON.stringify(mine), box = e.querySelector<HTMLElement>(':scope > .shown')
        if ((box?.dataset.key ?? '[]') !== key) { box?.remove(); if (mine.length) { const b = el('div', { class: 'shown' }, ...mine.map(thing)); b.dataset.key = key; e.append(b); if (phone.matches && v.aside) requestAnimationFrame(() => e.scrollIntoView({ behavior: 'smooth', block: 'start' })) } }
        const here = v.film?.area === a; if (here && stood !== e) { stood = e; e.prepend(player) }
        if (stood === e) player.hidden = !here
      }
    }
  }
  let moved = false
  const draw = () => {
    const v = c.view(), step = `${v.guide}/${v.menu.find(m => m.now)?.step}/${v.aside}`
    if (step !== wasStep) { if (wasStep) { if (filled()) unfill(); moved = true; if (phone.matches && !v.aside && wasStep.endsWith('true')) requestAnimationFrame(() => stage.scrollIntoView({ behavior: 'smooth', block: 'start' })) } wasStep = step }
    drawAreas(v); drawFilm(v); drawLabels(v)
    stage.classList.toggle('asks', v.aside || v.ended || !piece.guides.find(g => g.id === v.guide)!.steps[v.menu.find(m => m.now)?.step ?? 0]!.shows?.some(s => s.kind === 'film'))
    // Whoever goes by keyboard or listens is taken along to what is asked.
    if (moved) { moved = false; const card = areas.get('card'), on = document.activeElement; if (card && (!on || on === document.body || !on.isConnected || labels.contains(on))) card.focus({ preventScroll: true }) }
  }
  phone.addEventListener('change', () => draw())
  draw()
  if (!c.view().film) c.start()
}

const open = async () => {
  const place = /^\/([\w-]+)(?:@(\d+))?\/?$/.exec(decodeURIComponent(location.pathname))
  if (navigator.language.startsWith('nb') || navigator.language.startsWith('no')) say = WORDS_.nb
  if (!place) { message('Leitfaden', location.pathname === '/' ? say.root : say.nothing); return }
  const got = await fetch(`/pieces/${place[1]}/${place[2] ?? 'now'}.json`).catch(() => undefined)
  if (!got || got.status >= 500) { message(say.noNet, say.noNetSay, true); return }
  if (!got.ok || !got.headers.get('content-type')?.includes('json')) { message(say.nothing, say.nothingSay); return }
  const stored = await got.json() as Stored, { piece, faults } = read({ arranged: stored.arranged }, stored.films)
  if (!piece) { console.error(faults.join('\n')); message(say.broken, faults[0] ?? ''); return }
  say = WORDS_[piece.language as 'en' | 'nb']
  play(piece, stored, new URLSearchParams(location.search).get('guide') ?? undefined)
}
void open()
