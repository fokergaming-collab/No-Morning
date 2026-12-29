import {
  createElement,
  type IconNode,
  BookOpen,
  Settings,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  Play,
  Headphones,
  Pause,
  Flashlight,
  Heart,
  X,
  Zap,
  Timer,
  Focus,
  Eye,
  BatteryCharging,
  BatteryMedium,
  Brain,
  Sunrise,
  RefreshCw,
  Shield,
  ArrowLeft,
  EyeOff,
  Skull,
  Lightbulb,
  Check,
  Layers,
} from 'lucide'
import { clock, type Game } from './game.ts'

const icons: Record<string, IconNode> = {
  book: BookOpen,
  settings: Settings,
  sound: Volume2,
  mute: VolumeX,
  expand: Maximize,
  collapse: Minimize,
  play: Play,
  headphones: Headphones,
  pause: Pause,
  torch: Flashlight,
  heart: Heart,
  x: X,
  bolt: Zap,
  timer: Timer,
  focus: Focus,
  eye: Eye,
  battery: BatteryCharging,
  power: BatteryMedium,
  brain: Brain,
  sun: Sunrise,
  cycle: RefreshCw,
  shield: Shield,
  back: ArrowLeft,
  blind: EyeOff,
  death: Skull,
  buld: Lightbulb,
  check: Check,
  cards: Layers,
}
export const icon = (name: string) => createElement(icons[name]).outerHTML
export const el = (id: string) => document.getElementById(id)!
export const show = (id: string, yes: boolean) => (el(id).hidden = !yes)
export type SettingsData = {
  volume: number
  muted: boolean
  brightness: number
  reduced: boolean
}
export function setup() {
  document
    .querySelectorAll<HTMLElement>('[data-icon]')
    .forEach((x) => (x.innerHTML = icon(x.dataset.icon!)))
  // Broken ink, paper fibres and flecks punched into the lettering.
  const canvas = document.createElement('canvas')
  canvas.width = 900
  canvas.height = 620
  const p = canvas.getContext('2d')!
  p.fillRect(0, 0, 900, 620)
  p.globalCompositeOperation = 'destination-out'
  let seed = 134
  const r = () => (seed = Math.imul(seed, 16807) >>> 0) / 4294967296
  for (let i = 0; i < 2530; i++) {
    const x = r() * 900,
      y = r() * 620,
      size = r() ** 5
    p.globalAlpha = 0.16 + r() * 0.84
    p.fillRect(x, y, size * 6, size * 3)
    if (i % 13 === 0) p.fillRect(x, y, 0.9 + r(), r() * 85)
    for (let j = 0; j < 20; j++) {
      const d = r() * 24
      p.fillRect(x + (r() - 0.5) * d * 2, y + (r() - 0.5) * d, 0.55 + r() * 2, 0.6 + r() * 2)
    }
  }
  document.documentElement.style.setProperty('--wear', 'url(' + canvas.toDataURL() + ')')
}
export function syncSettings(s: SettingsData) {
  const muted = s.muted || s.volume === 0
  el('sound').innerHTML = icon(muted ? 'mute' : 'sound')
  el('sound').ariaLabel = muted ? 'Włącz dźwięk' : 'Wycisz dźwięk'
  document.body.classList.toggle('still', s.reduced)
  document.body.style.setProperty('--light', String(s.brightness))
}
export function populateDialog(view: string, g: Game, s: SettingsData, best: number) {
  const overlay = el('overlay')
  overlay.className = view
  const close = '<button id="close" class="close" aria-label="Wróć">' + icon('x') + '</button>'
  const title = (cap: string, head: string) =>
    '<div class="mono cap">' + cap + '</div><h2 id="heading">' + head + '</h2>'
  const primary = (id: string, name: string) =>
    '<button class="cta" id="' + id + '">' + icon('play') + name + '</button>'
  const back = '<button id="homeBtn" class="secondary">' + icon('back') + 'Menu główne</button>'
  let html = ''
  if (view === 'how')
    html =
      close +
      title('Instrukcja  /  Alejka 03', 'Jak grać') +
      '<p class="intro">Przetrwaj od północy do 06:00. Nasłuchuj kroków i patrz na oczy.</p>' +
      '<article>' +
      icon('eye') +
      '<p><b>Białe oczy — błysk</b>Wciśnij spację, kliknij lub dotknij ekranu. Traf od razu, żeby zdobyć więcej EXP.</p></article>' +
      '<article class="red">' +
      icon('blind') +
      '<p><b>Czerwone oczy — czekaj</b>Nie włączaj latarki. Stwór odejdzie, a Ty dostaniesz EXP za unik.</p></article>' +
      '<article>' +
      icon('battery') +
      '<p><b>Oszczędzaj energię</b>Jeden błysk kosztuje 6% baterii. Po nim latarka potrzebuje chwili, żeby znów zadziałać.</p></article>' +
      '<article>' +
      icon('cards') +
      '<p><b>Dobieraj ulepszenia</b>Po awansie czas stanie. Wybierz jedną kartę na resztę zmiany.</p></article>' +
      '<div class="warning">Gra zawiera nagłe dźwięki i migające światło. Efekty możesz ograniczyć w ustawieniach.</div>' +
      primary('okay', 'Rozumiem')
  if (view === 'settings') {
    const range = (id: string, label: string, v: number, min: number, max: number) =>
      '<label for="' +
      id +
      '">' +
      label +
      '<output id="' +
      id +
      'Val">' +
      Math.round(v * 100) +
      '%</output></label><input id="' +
      id +
      '" type="range" min="' +
      min +
      '" max="' +
      max +
      '" value="' +
      Math.round(v * 100) +
      '">'
    const check = (id: string, label: string, checked: boolean) =>
      '<label class="toggle">' +
      label +
      '<input type="checkbox" id="' +
      id +
      '" ' +
      (checked ? 'checked' : '') +
      '></label>'
    html =
      close +
      title('Obraz i dźwięk', 'Ustawienia') +
      range('volume', 'Głośność', s.muted ? 0 : s.volume, 0, 100) +
      range('brightness', 'Jasność', s.brightness, 65, 180) +
      check('reduced', 'Ogranicz błyski i wstrząsy', s.reduced) +
      '<div class="warning">Ustawienia zapisują się na tym urządzeniu.<br>Efekty dźwiękowe wygenerowano w ElevenLabs.</div><button id="okay" class="cta">' +
      icon('check') +
      'Gotowe</button>'
  }
  if (view === 'paused')
    html =
      close +
      title('Nocna zmiana  /  ' + clock(g.stats.time), 'Pauza') +
      '<p class="intro">Poziom ' +
      g.level +
      ' &nbsp; · &nbsp; ' +
      g.earned +
      ' EXP &nbsp; · &nbsp; ' +
      g.defenses +
      ' obron</p>' +
      '<div class="warning">Koszt błysku ' +
      Number(g.stats.cost.toFixed(2)) +
      '% &nbsp; · &nbsp; Ładowanie ' +
      g.stats.delay.toFixed(2) +
      ' s</div>' +
      (g.selected.length
        ? '<div class="owned">' +
          g.selected
            .map((c) => '<span title="' + c.description + '">' + icon(c.icon) + c.name + '</span>')
            .join('') +
          '</div>'
        : '') +
      primary('resume', 'Wznów zmianę') +
      '<button id="pauseSettings" class="secondary">' +
      icon('settings') +
      'Ustawienia</button>' +
      back
  if (view === 'cards') {
    html =
      title('Awans  /  Poziom ' + g.level, 'Wybierz kartę') +
      '<p class="intro">Czas zatrzymany &nbsp; · &nbsp; Jedno ulepszenie do końca zmiany</p><div class="deck">' +
      g.offers
        .map(
          (c, i) =>
            '<button class="card" data-pick="' +
            i +
            '"><div class="mono"><span>◆ ' +
            c.rarity +
            '</span><kbd>' +
            (i + 1) +
            '</kbd></div><div class="symbol">' +
            icon(c.icon) +
            '</div><div class="info"><strong>' +
            c.name +
            '</strong><p>' +
            c.description +
            '</p></div></button>',
        )
        .join('') +
      '</div>'
  }
  if (view === 'won' || view === 'lost') {
    const won = view === 'won'
    html =
      title('Alejka 03  /  ' + clock(g.stats.time), won ? 'Świt' : 'Dopadł cię') +
      '<p class="intro">' +
      (won ? 'Skończyła się zmiana. Możesz wrócić do domu.' : g.reason) +
      '</p>' +
      '<div class="totals"><span>Obrony<b>' +
      g.defenses +
      '</b></span><span>Poziom<b>' +
      g.level +
      '</b></span><span>EXP<b>' +
      g.earned +
      '</b></span></div>' +
      '<p class="mono best">Rekord &nbsp; ' +
      best +
      ' EXP</p>' +
      primary('retry', 'Zagraj ponownie') +
      back
  }
  overlay.innerHTML = '<div class="panel">' + html + '</div>'
  show('overlay', true)
  overlay.querySelector<HTMLElement>('.cta,.card')?.focus({ preventScroll: true })
}
const put = (id: string, text: string) => {
  if (el(id).textContent !== text) el(id).textContent = text
}
export function hud(g: Game) {
  const s = g.stats,
    e = g.enemy
  put('clock', clock(s.time))
  if (el('hearts').childElementCount !== s.lives) el('hearts').innerHTML = icon('heart').repeat(s.lives)
  put('level', 'Poz. ' + g.level)
  put('points', g.xp + ' / ' + g.goal + ' EXP')
  // Keep the two battery readings in sync, even for fractional energy costs.
  const power =
    (s.power < 10 ? Math.floor(s.power * 10) / 10 : Math.floor(s.power)).toString().replace('.', ',') +
    '%'
  put('pct', power)
  el('cell').style.setProperty('--power', s.power + '%')
  el('cell').parentElement!.classList.toggle('empty', s.power < 18)
  el('xp').style.width = Math.min(100, (g.xp / g.goal) * 100) + '%'
  const caught = e?.stage === 'leap'
  const locked = e?.stage === 'recoil' && g.cooldown <= 0
  const unavailable = !g.ready || locked || caught
  el('hud').classList.toggle('caught', caught)
  const fire = el('fire') as HTMLButtonElement
  if (fire.disabled !== unavailable) fire.disabled = unavailable
  fire.classList.toggle('wait', unavailable)
  fire.classList.toggle('lit', g.flash > 0.44)
  const fraction = locked ? 0 : Math.min(1 - g.cooldown / s.delay, s.power / s.cost)
  el('charge').style.strokeDashoffset = String(100 * (1 - fraction))
  const delay = Math.ceil(g.cooldown * 10) / 10
  const label =
    locked || caught
      ? '…'
      : g.cooldown > 0
        ? delay.toFixed(1).replace('.', ',') + ' s'
        : g.ready
          ? 'Świeć'
          : power
  const description =
    locked || caught ? 'Latarka niedostępna' : !g.ready && !g.cooldown ? 'Bateria ' + power : label
  if (fire.ariaLabel !== description) fire.ariaLabel = description
  put('label', label)
  const result =
    g.toast.includes('EXP') || g.toast.includes('życie') || g.selected.at(-1)?.name === g.toast
  put('toast', result && g.toastTime > 0 ? g.toast : '')
}
