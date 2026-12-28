import '@fontsource/anton/latin-400.css'
import '@fontsource/barlow-condensed/latin-600.css'
import '@fontsource/barlow-condensed/latin-ext-600.css'
import '@fontsource/ibm-plex-mono/latin-500.css'
import '@fontsource/ibm-plex-mono/latin-ext-500.css'
import './style.css'
import { Game } from './game.ts'
import { Sound } from './audio.ts'
import { el, show, setup, icon, hud, populateDialog, syncSettings, type SettingsData } from './ui.ts'
import type { Store } from './scene.ts'

const sound = new Sound()
const game = new Game((cue, side) => sound.play(cue, side))
const settings: SettingsData = {
  volume: 0.65,
  muted: false,
  hints: true,
  reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
  brightness: 1,
}
let best = 0
try {
  Object.assign(settings, JSON.parse(localStorage.getItem('nm-settings') || '{}'))
  best = Number(localStorage.getItem('nm-best')) || 0
} catch {}
function save() {
  syncSettings(settings)
  try {
    localStorage.setItem('nm-settings', JSON.stringify(settings))
    localStorage.setItem('nm-best', String(best))
  } catch {}
}

let scene: Store | undefined
let loading: Promise<void> | undefined
function prepare() {
  return (loading ??= import('./scene.ts').then(async ({ Store }) => {
    scene = await Store.load(el('scene') as HTMLCanvasElement)
  }))
}
setup()
syncSettings(settings)
let oldPhase = '',
  modal = '',
  time = 0,
  last = 0
const dialog = (name: string) => {
  modal = name
  document.body.classList.toggle('dialog', !!name)
  if (name) populateDialog(name, game, settings, best)
  else {
    show('overlay', false)
    el('overlay').replaceChildren()
  }
}
function refresh() {
  oldPhase = game.phase
  const menu = game.phase === 'menu',
    play = game.phase === 'running'
  show('home', menu)
  show('menu', menu)
  show('scene', !menu)
  show('hud', play)
  show('pause', play)
  show('frame', menu)
  if (game.phase === 'lost' || game.phase === 'won') {
    best = Math.max(best, game.earned)
    save()
  }
  dialog(menu || play ? '' : game.phase)
  if (play) {
    hud(game, settings)
    if (document.hidden) game.pause()
  }
}
async function start() {
  const button = el('start') as HTMLButtonElement
  if (button.disabled) return
  button.disabled = true
  const label = icon('play') + 'Rozpocznij zmianę'
  button.textContent = 'Wczytywanie…'
  try {
    await prepare()
    button.innerHTML = label
    game.start()
    time = 0
    last = performance.now()
    refresh()
  } catch (err) {
    console.error(err)
    el('start').textContent = String(err).includes('WebGL') ? 'Wymagany WebGL 2' : 'Spróbuj ponownie'
    loading = undefined
  } finally {
    button.disabled = false
  }
}
function togglePause() {
  game.pause()
  refresh()
}
function close() {
  if (modal === 'paused') togglePause()
  else if (modal === 'how' || modal === 'settings') dialog(game.phase === 'paused' ? 'paused' : '')
}
function mute() {
  settings.muted = !(settings.muted || !settings.volume)
  if (!settings.volume) settings.volume = 0.65
  save()
}
async function fullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {
    show('expand', false)
  }
}
if (!document.fullscreenEnabled) show('expand', false)
document.addEventListener('fullscreenchange', () => {
  el('expand').innerHTML = icon(document.fullscreenElement ? 'collapse' : 'expand')
  el('expand').ariaLabel = document.fullscreenElement ? 'Zamknij pełny ekran' : 'Pełny ekran'
})
document.addEventListener('input', (e) => {
  const field = e.target as HTMLInputElement
  const key = field.id
  if (key === 'brightness' || key === 'volume') {
    settings[key] = Number(field.value) / 100
    el(key + 'Val').textContent = field.value + '%'
    if (key === 'volume') settings.muted = false
  }
  if (key === 'hints' || key === 'reduced') settings[key] = field.checked
  save()
  if (game.phase === 'paused') scene?.draw(game, time, settings.brightness, settings.reduced)
})
document.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || !e.isPrimary) return
  sound.init()
  if (game.phase === 'running' && !(e.target as HTMLElement).closest('.tools,#overlay')) game.fire()
})
document.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('button')
  if (!b) return
  sound.init()
  if (b.id !== 'fire' && b.id !== 'sound') sound.play('select')
  if (b.dataset.pick != null) game.choose(Number(b.dataset.pick))
  switch (b.id) {
    case 'start':
    case 'retry':
      void start()
      break
    case 'settings':
    case 'pauseSettings':
      dialog('settings')
      break
    case 'how':
      dialog('how')
      break
    case 'homeBtn':
      game.phase = 'menu'
      refresh()
      break
    case 'close':
    case 'okay':
      close()
      break
    case 'pause':
    case 'resume':
      togglePause()
      break
    case 'sound':
      mute()
      break
    case 'expand':
      void fullscreen()
      break
    case 'fire':
      if (e.detail === 0) game.fire()
      break
  }
})
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
  if (e.key === 'Tab' && modal) {
    const focusables = Array.from(el('overlay').querySelectorAll<HTMLElement>('button,input'))
    const i = focusables.indexOf(document.activeElement as HTMLElement)
    e.preventDefault()
    focusables[(i + (e.shiftKey ? -1 : 1) + focusables.length) % focusables.length]?.focus()
    return
  }
  sound.init()
  if (e.code === 'Escape') {
    if (modal) close()
    else if (game.phase === 'running') togglePause()
  }
  if (game.phase === 'cards' && /^[123]$/.test(e.key)) game.choose(Number(e.key) - 1)
  if (e.code === 'Space' && game.phase === 'running') {
    e.preventDefault()
    game.fire()
  }
  if (e.code === 'KeyM' && !modal) mute()
  if (e.code === 'KeyF' && !modal) void fullscreen()
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.phase === 'running') togglePause()
  last = performance.now()
})
window.addEventListener('resize', () => {
  scene?.resize()
  if (game.phase !== 'menu') scene?.draw(game, time, settings.brightness, settings.reduced)
})
function frame(now: number) {
  const dt = Math.max(0, Math.min(0.125, (now - last) / 1000))
  last = now
  if (game.phase === 'running') {
    time += dt
    game.update(dt)
    scene?.draw(game, time, settings.brightness, settings.reduced)
    hud(game, settings)
  }
  if (oldPhase !== game.phase) refresh()
  sound.update(
    settings.muted || document.hidden ? 0 : settings.volume,
    game.phase === 'running'
      ? 'game'
      : game.phase === 'menu'
        ? 'menu'
        : game.phase === 'lost' || game.phase === 'won'
          ? 'end'
          : 'pause',
    game.tension,
  )
  requestAnimationFrame(frame)
}
if (import.meta.env.DEV) Object.assign(window, { nm: { game, sound, settings } })
refresh()
requestAnimationFrame(() => document.body.classList.add('loaded'))
requestAnimationFrame(frame)
window.addEventListener('load', () => {
  if ('WebGL2RenderingContext' in window)
    void prepare().catch(() => {
      loading = undefined
    })
})
