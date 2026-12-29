import type { Cue } from './events.ts'
const clips = [
  'ambient',
  'fridge',
  'click',
  'step',
  'crack',
  'can',
  'clang',
  'scare',
  'growl',
  'repel',
] as const
type Clip = (typeof clips)[number]
type Mode = 'menu' | 'game' | 'pause' | 'end'

const vary = (amount: number) => 1 + (Math.random() * 2 - 1) * amount

// A short, diffuse stereo tail. The first 18 ms stay clear for directional cues.
function room(ctx: AudioContext) {
  const impulse = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 1.65), ctx.sampleRate)
  for (let ear = 0; ear < 2; ear++) {
    const data = impulse.getChannelData(ear)
    for (let i = Math.floor(ctx.sampleRate * 0.018); i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp((-7 * i) / data.length)
    }
  }
  return new ConvolverNode(ctx, { buffer: impulse })
}

function mixer(ctx: AudioContext) {
  const master = new GainNode(ctx, { gain: 0 })
  const limiter = new DynamicsCompressorNode(ctx, {
    threshold: -12,
    ratio: 10,
    knee: 9,
    attack: 0.002,
    release: 0.24,
  })
  const meter = new AnalyserNode(ctx, { fftSize: 1024 })
  const ambience = new GainNode(ctx, { gain: 0 })
  const fridge = new GainNode(ctx, { gain: 0 })
  const effects = new GainNode(ctx)
  const reflections = room(ctx)
  // Shared air noise for close breathing and the tips dragging on metal.
  const air = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 2), ctx.sampleRate)
  const samples = air.getChannelData(0)
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
  const buzz = new GainNode(ctx)
  const lowpass = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 8500 })
  ambience.connect(lowpass)
  fridge.connect(buzz).connect(lowpass)
  lowpass.connect(limiter)
  effects.connect(limiter)
  effects
    .connect(reflections)
    .connect(new GainNode(ctx, { gain: 0.27 }))
    .connect(limiter)
  limiter.connect(master).connect(meter).connect(ctx.destination)
  return { master, ambience, fridge, effects, buzz, meter, lowpass, air }
}

export class Sound {
  private ctx?: AudioContext
  private bus?: ReturnType<typeof mixer>
  private buffers = new Map<Clip, AudioBuffer>()
  private meterData = new Float32Array(1024)
  private mode: Mode = 'menu'
  private volume = 0.7
  private tension = 0

  get ready() {
    return this.buffers.size === clips.length
  }

  get level() {
    if (!this.bus || this.ctx?.state !== 'running') return 0
    this.bus.meter.getFloatTimeDomainData(this.meterData)
    let peak = 0
    for (const sample of this.meterData) peak = Math.max(peak, Math.abs(sample))
    return peak
  }

  // Called directly from a user gesture, including after a mobile OS interruption.
  init() {
    if (typeof AudioContext === 'undefined') return
    if (!this.ctx) {
      const ctx = (this.ctx = new AudioContext({ latencyHint: 'interactive' }))
      this.bus = mixer(ctx)
      this.mix()
      for (const name of clips) {
        this.load(ctx, name).catch(() => console.warn('Nie udało się wczytać dźwięku', name))
      }
    }
    if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => {})
  }

  private async load(ctx: AudioContext, name: Clip) {
    const response = await fetch('/audio/' + name + '.mp3')
    if (!response.ok) throw new Error(response.statusText)
    const buffer = await ctx.decodeAudioData(await response.arrayBuffer())
    this.buffers.set(name, buffer)
    if ((name !== 'ambient' && name !== 'fridge') || !this.bus) return

    // Crossfade into the head of the clip before wrapping. Skip the recorded
    // compressor power-down, which belongs to the separate flicker cue.
    const fade = Math.floor(0.35 * buffer.sampleRate)
    const end = Math.floor(buffer.length * (name === 'fridge' ? 0.77 : 1))
    for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
      const samples = buffer.getChannelData(channel)
      for (let i = 0; i < fade; i++) {
        const k = end - fade + i
        samples[k] += (samples[i] - samples[k]) * (i / fade)
      }
    }
    const loop = new AudioBufferSourceNode(ctx, {
      buffer,
      loop: true,
      loopStart: fade / buffer.sampleRate,
      loopEnd: end / buffer.sampleRate,
    })
    const fadeIn = new GainNode(ctx, { gain: 0 })
    fadeIn.gain.setTargetAtTime(1, ctx.currentTime, 0.35)
    loop.connect(fadeIn).connect(name === 'fridge' ? this.bus.fridge : this.bus.ambience)
    loop.start()
  }

  update(volume: number, mode: Mode, tension: number) {
    const v = Math.max(0, Math.min(1, volume))
    const t = Math.round(Math.max(0, Math.min(1, tension)) * 40) / 40
    if (mode === this.mode && v === this.volume && t === this.tension) return
    this.volume = v
    this.mode = mode
    this.tension = t
    this.mix()
  }

  private mix() {
    if (!this.ctx || !this.bus) return
    const { master, ambience, fridge, lowpass, effects } = this.bus
    const now = this.ctx.currentTime
    const paused = this.mode === 'pause'
    const playing = this.mode === 'game'
    const tension = playing ? this.tension : 0
    master.gain.setTargetAtTime(this.volume * 0.8, now, 0.012)
    ambience.gain.setTargetAtTime(paused ? 0.035 : 0.15 + tension * 0.15, now, 0.25)
    fridge.gain.setTargetAtTime(playing ? 0.53 - tension * 0.35 : 0.08, now, 0.14)
    lowpass.frequency.setTargetAtTime(paused ? 420 : 8500 - tension * 5900, now, 0.16)
    effects.gain.setTargetAtTime(paused ? 0.29 : 1, now, 0.04)
  }

  play(cue: Cue, side = 0) {
    if (!this.ctx || !this.bus || !this.volume) return
    const ctx = this.ctx
    const output = this.bus.effects
    const now = ctx.currentTime
    const x = Math.max(-1, Math.min(1, side))
    const pan = (node: AudioNode, distance: number, start: number, height = 0.1) => {
      if (!distance) {
        node.connect(output)
        return
      }
      const position = new PannerNode(ctx, {
        panningModel: 'HRTF',
        distanceModel: 'inverse',
        rolloffFactor: 0.25,
        positionX: x * distance,
        positionY: height,
        positionZ: -(1 - Math.abs(x) * 0.5) * distance,
      })
      if (cue === 'breath') {
        // An exhale passes behind the ear, on the side of the silhouette.
        position.positionZ.setValueAtTime(0.82, start)
        position.positionZ.linearRampToValueAtTime(-0.15, start + 1.15)
        position.positionX.setValueAtTime(x * 1.1, start)
        position.positionX.linearRampToValueAtTime(x * 0.32, start + 1.15)
      } else if (cue === 'ambush') {
        position.positionX.setValueAtTime(x * distance, start)
        position.positionX.linearRampToValueAtTime(-x * 0.2, start + 0.29)
        position.positionZ.setValueAtTime(-distance, start)
        position.positionZ.linearRampToValueAtTime(-0.19, start + 0.29)
      }
      node.connect(position).connect(output)
    }
    const sample = (
      name: Clip,
      gain: number,
      speed: number,
      distance = 0,
      delay = 0,
      limit = 0,
    ) => {
      const buffer = this.buffers.get(name)
      if (!buffer) return
      const source = new AudioBufferSourceNode(ctx, { buffer, playbackRate: speed })
      const level = new GainNode(ctx, { gain })
      source.connect(level)
      const height = name === 'step' ? -0.9 : cue === 'rattle' ? 1.6 : 0.1
      pan(level, distance, now + delay, height)
      source.start(now + delay)
      if (limit > 0) {
        const end = now + delay + limit
        level.gain.setValueAtTime(gain, end - limit * 0.42)
        level.gain.linearRampToValueAtTime(0, end)
        source.stop(end)
      }
    }
    const air = this.bus.air
    const friction = (
      duration: number,
      from: number,
      to: number,
      q: number,
      gain: number,
      distance: number,
    ) => {
      const source = new AudioBufferSourceNode(ctx, { buffer: air })
      const filter = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: from, Q: q })
      const envelope = new GainNode(ctx, { gain: 0 })
      filter.frequency.setValueAtTime(from, now)
      filter.frequency.exponentialRampToValueAtTime(to, now + duration)
      envelope.gain.setValueAtTime(0, now)
      envelope.gain.linearRampToValueAtTime(gain, now + duration * 0.28)
      envelope.gain.exponentialRampToValueAtTime(0.0001, now + duration)
      source.connect(filter).connect(envelope)
      pan(envelope, distance, now)
      source.start(now, Math.random() * (air.duration - duration), duration)
    }

    // Fast, non-melodic transients reinforce impacts even on small speakers.
    const pulse = (high: number, low: number, gain: number, duration: number, delay = 0) => {
      const start = now + delay
      const source = new OscillatorNode(ctx, { frequency: high })
      const level = new GainNode(ctx, { gain: 0 })
      source.frequency.exponentialRampToValueAtTime(low, start + duration)
      level.gain.setValueAtTime(0, start)
      level.gain.linearRampToValueAtTime(gain, start + 0.006)
      level.gain.exponentialRampToValueAtTime(0.0001, start + duration)
      source.connect(level).connect(output)
      source.start(start)
      source.stop(start + duration)
    }

    switch (cue) {
      case 'crack':
        sample('crack', 0.73, vary(0.22), 2.4)
        break
      case 'step':
        sample('step', 0.82, 0.8 * vary(0.17), 3.8 - this.tension * 2.7)
        pulse(115, 39, 0.075, 0.19, 0.04)
        break
      case 'growl':
        sample('growl', 0.44, 0.93 * vary(0.2), 1.8)
        break
      case 'click':
        sample('click', 0.47, vary(0.08))
        pulse(480, 78, 0.09, 0.07)
        break
      case 'can':
        sample('clang', 0.62, 1.34, 2.7)
        sample('can', 1.32, 1.08, 2.2, 0.13)
        sample('clang', 0.22, 1.49, 2, 0.36)
        break
      case 'flicker': {
        const power = this.bus.buzz.gain
        power.cancelScheduledValues(now)
        for (const delay of [0, 0.17, 0.46]) {
          power.setTargetAtTime(0, now + delay, 0.008)
          power.setTargetAtTime(1, now + delay + 0.09, 0.012)
          sample('crack', 0.29, vary(0.28) * 1.5, 3.3, delay)
        }
        break
      }
      case 'heart':
        pulse(116, 49, 0.085 + 0.08 * this.tension, 0.23)
        pulse(93, 46, 0.07, 0.24, 0.145)
        break
      case 'breath':
        friction(1.7, 1950, 480, 1.6, 0.18, 0.86)
        sample('repel', 0.105, 0.47, 1.4, 0, 1.9)
        sample('growl', 0.064, 0.57, 1.1, 0.14, 1.5)
        break
      case 'scrape': {
        const distance = 3.9 - this.tension * 2.7
        friction(0.84, 1800 * vary(0.2), 470, 12, 0.26, distance)
        sample('can', 0.44, 0.52 * vary(0.18), distance, 0, 0.92)
        sample('crack', 0.28, 0.66, distance, 0.07)
        break
      }
      case 'rattle':
        for (const [i, delay] of [0, 0.08, 0.23, 0.51].entries())
          sample('clang', 0.29 - i * 0.035, 0.55 + i * 0.19, 2.1, delay, 0.55)
        break
      case 'ambush':
        pulse(182, 29, 0.26, 0.4)
        sample('growl', 0.62, 0.68, 1.35)
        sample('scare', 0.56, 1.21, 0.6, 0.095)
        sample('repel', 0.28, 1.55, 1, 0.44)
        break
      case 'scare':
        sample('crack', 0.43, 0.57, 0.6, 0.22)
        sample('scare', 0.12, 1.18, 0.7, 0.27)
        sample('scare', 0.77, 0.83 * vary(0.05))
        sample('growl', 0.36, 1.12)
        pulse(141, 30, 0.36, 0.58)
        break
      case 'repel':
        sample('repel', 0.71, vary(0.07), 1.2)
        pulse(265, 41, 0.23, 0.42)
        break
      case 'select':
        pulse(810, 240, 0.052, 0.052)
        sample('click', 0.18, 1.74)
        break
      case 'reward':
        sample('click', 0.25, 0.7)
        pulse(380, 1560, 0.13, 0.56)
        break
      case 'dawn':
        pulse(1460, 1440, 0.095, 1.3)
        pulse(1460, 1440, 0.09, 1.3, 0.35)
        break
    }
  }
}
