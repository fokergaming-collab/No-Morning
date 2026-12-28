export interface Stats {
  power: number
  lives: number
  cost: number
  delay: number
  time: number
  grace: number
  refund: number
  regen: number
  perfect: number
  multiplier: number
}
export const initialStats = (): Stats => ({
  power: 100,
  lives: 2,
  cost: 6,
  delay: 2.45,
  time: 0,
  grace: 0,
  refund: 1,
  regen: 0.17,
  perfect: 0.43,
  multiplier: 1,
})

export type Card = {
  rarity: 'Zwykła' | 'Rzadka' | 'Epicka'
  icon: string
  name: string
  description: string
  use: (s: Stats) => void
  when?: (s: Stats) => boolean
}
export const deck: Card[] = [
  {
    rarity: 'Zwykła',
    icon: 'battery',
    name: 'Zapasowe ogniwa',
    description: 'Odzyskaj 35% baterii.',
    use: (s) => (s.power = Math.min(100, s.power + 35)),
    when: (s) => s.power < 86,
  },
  {
    rarity: 'Zwykła',
    icon: 'timer',
    name: 'Ostatni autobus',
    description: 'Przesuń zegar o 16 minut do przodu.',
    use: (s) => (s.time += 8),
  },
  {
    rarity: 'Zwykła',
    icon: 'bolt',
    name: 'Szybki styk',
    description: 'Ładowanie po błysku trwa o 25% krócej.',
    use: (s) => (s.delay *= 0.75),
  },
  {
    rarity: 'Zwykła',
    icon: 'focus',
    name: 'Zimna krew',
    description: 'Masz 0,25 s więcej na idealny błysk.',
    use: (s) => (s.perfect += 0.25),
  },
  {
    rarity: 'Rzadka',
    icon: 'eye',
    name: 'Szósty zmysł',
    description: 'Zyskujesz 0,4 s więcej na odparcie ataku.',
    use: (s) => (s.grace += 0.4),
  },
  {
    rarity: 'Rzadka',
    icon: 'power',
    name: 'Oszczędny tryb',
    description: 'Każdy błysk zużywa o 20% mniej energii.',
    use: (s) => (s.cost *= 0.8),
  },
  {
    rarity: 'Rzadka',
    icon: 'brain',
    name: 'Pamięć mięśniowa',
    description: 'Zdobywasz o 35% więcej EXP za każdą obronę.',
    use: (s) => (s.multiplier *= 1.35),
  },
  {
    rarity: 'Epicka',
    icon: 'heart',
    name: 'Drugi oddech',
    description: 'Dostajesz dodatkowe życie do końca zmiany.',
    use: (s) => s.lives++,
    when: (s) => s.lives < 4,
  },
  {
    rarity: 'Epicka',
    icon: 'sun',
    name: 'Fałszywy świt',
    description: 'Przesuń zegar o 30 minut i odzyskaj 15% baterii.',
    use: (s) => {
      s.time += 15
      s.power = Math.min(100, s.power + 15)
    },
  },
  {
    rarity: 'Epicka',
    icon: 'cycle',
    name: 'Dynamo',
    description: 'Bateria odzyskuje dodatkowe 4% co 10 sekund.',
    use: (s) => (s.regen += 0.4),
  },
  {
    rarity: 'Epicka',
    icon: 'shield',
    name: 'Przewodnik',
    description: 'Idealny błysk zwraca dodatkowe 3% baterii.',
    use: (s) => (s.refund += 3),
    when: (s) => s.refund < s.cost,
  },
]
export function deal(stats: Stats, random: () => number) {
  return (['Zwykła', 'Rzadka', 'Epicka'] as const).map((rarity) => {
    const pool = deck.filter((c) => c.rarity === rarity && (!c.when || c.when(stats)))
    return pool[Math.floor(random() * pool.length)]
  })
}
