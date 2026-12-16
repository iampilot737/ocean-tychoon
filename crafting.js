import { t } from './language.js'
export const recipes = [
  {
    id: 'rope',
    name: 'Rope',
    icon: '🪢',
    cost: { 3: 5 },
    detail: 'Twist leaves into one rope.',
  },
  {
    id: 'rod',
    name: 'Fishing rod',
    icon: '🎣',
    cost: { 1: 5, 9: 3 },
    detail:
      'Equip with F. Cast, then click when the line is in the green zone.',
  },
  {
    id: 'fire',
    name: 'Campfire',
    icon: '🔥',
    cost: { 1: 5 },
    detail: 'Cook one fish in 6 seconds. Reusable.',
  },
  {
    id: 'water',
    name: 'Water purifier',
    icon: '💧',
    cost: { 2: 5, 4: 3 },
    detail: 'Produces a drink every 30 seconds. Holds 3.',
  },
  {
    id: 'armour',
    name: 'Scrap armour',
    icon: '🛡️',
    cost: { 4: 13 },
    detail: 'Halves shark bite damage. Equip in your bag.',
  },
  {
    id: 'beam',
    name: 'Support beam',
    icon: '🏗️',
    cost: { 1: 5, 4: 3 },
    detail: 'Adds a landing one floor above you.',
  },
  {
    id: 'stairs',
    name: 'Stairs',
    icon: '🪜',
    cost: { 1: 5 },
    detail: 'Snap beside a landing. Walk up from the low end.',
  },
  {
    id: 'floor',
    name: 'Upper floor',
    icon: '🟫',
    cost: { 1: 3 },
    detail: 'Build above the raft or extend a floor without a beam.',
  },
  {
    id: 'chest',
    name: 'Storage chest',
    icon: '🧰',
    cost: { 1: 3, 4: 3 },
    detail: 'Store supplies for yourself and your crew.',
  },
  {
    id: 'window',
    name: 'Window',
    icon: '🪟',
    cost: { 1: 3, 2: 2 },
    detail: 'Face the view to place a framed window.',
  },
  {
    id: 'door',
    name: 'Door',
    icon: '🚪',
    cost: { 1: 3, 4: 3 },
    detail: 'Face the doorway to open or close it.',
  },
  {
    id: 'zip',
    name: 'Zipline post',
    icon: '🚡',
    cost: { 1: 3, 9: 3 },
    detail: 'Build two posts to ride between them in either direction.',
  },
  {
    id: 'net',
    name: 'Collection net',
    icon: '🥅',
    cost: { 1: 5, 9: 3 },
    detail: 'Place on an edge. Holds 10 drifting items until collected.',
  },
  {
    id: 'sword',
    name: 'Sword',
    icon: '⚔️',
    cost: { 1: 13, 4: 5 },
    detail:
      'Friendly fire • Hit a nearby crewmate for 20 HP. Armour halves damage.',
  },
  {
    id: 'bow',
    name: 'Bow',
    icon: '🏹',
    cost: { 1: 5, 4: 2 },
    detail: 'Includes 10 arrows. Equip to shoot.',
  },
  {
    id: 'arrows',
    name: 'Arrows',
    icon: '➶',
    cost: { 1: 2, 4: 1 },
    detail: 'Craft 10 arrows for your bow.',
  },
  {
    id: 'boat',
    name: 'Treasure boat',
    icon: '⛵',
    cost: { 1: 20, 4: 10 },
    detail: 'Reusable boat for island treasure hunts.',
  },
]

export function canMake(bag, recipe) {
  return (
    !(recipe.id === 'bow' && bag[16]) &&
    !(recipe.id === 'arrows' && !bag[16]) &&
    !(recipe.id === 'boat' && bag[15]) &&
    !(recipe.id === 'armour' && bag[12]) &&
    !(recipe.id === 'sword' && bag[14]) &&
    !(recipe.id === 'rod' && bag[11]) &&
    Object.entries(recipe.cost).every(([slot, n]) => bag[slot] >= n)
  )
}

export function spend(bag, recipe) {
  if (!canMake(bag, recipe)) return false
  for (const [slot, n] of Object.entries(recipe.cost)) bag[slot] -= n
  if (recipe.id === 'bow') {
    bag[14] ??= 0
    bag[15] ??= 0
    bag[16] = 1
    bag[17] = 10
  }
  if (recipe.id === 'arrows') bag[17] += 10
  if (recipe.id === 'boat') {
    bag[14] ??= 0
    bag[15] = 1
  }
  if (recipe.id === 'rope') bag[9]++
  if (recipe.id === 'sword') bag[14] = 1
  if (recipe.id === 'rod') bag[11] = 1
  if (recipe.id === 'armour') bag[12] = 1
  return true
}

export function advanceStation(station, dt) {
  if (station.id === 'water') {
    if (station.stock === 3) return
    station.elapsed += dt
    while (station.elapsed >= 30 && station.stock < 3) {
      station.elapsed -= 30
      station.stock++
    }
    if (station.stock === 3) station.elapsed = 0
  } else if (station.remaining > 0) {
    station.remaining = Math.max(0, station.remaining - dt)
    if (station.remaining < 1e-8) {
      station.remaining = 0
      station.stock = 1
    }
  }
}

export function stationHint(s, bag) {
  if (s.id === 'water')
    return s.stock
      ? t('E • Collect {0} fresh water', s.stock)
      : t('Purifying water • {0}s', Math.ceil(30 - s.elapsed))
  if (s.stock) return t('E • Collect cooked fish')
  if (s.remaining) return t('Cooking fish • {0}s', Math.ceil(s.remaining))
  return bag[10] ? t('E • Cook a fish') : t('Campfire • Catch a fish first')
}

export function interact(s, bag) {
  if (s.stock) {
    const water = s.id === 'water'
    bag[water ? 6 : 5] += s.stock
    const result = water
      ? t('+{0} fresh water • Drink with slot 7', s.stock)
      : t('+1 cooked fish • Eat with slot 6')
    s.stock = 0
    return result
  }
  if (s.id === 'fire' && !s.remaining && bag[10]) {
    bag[10]--
    s.remaining = 6
    return t('Fish on the fire')
  }
  return stationHint(s, bag)
}
