export const species = [
  ['🐬', 'Dolphin', '+1 wood per successful hook haul'],
  ['🐢', 'Turtle', '30% less shark damage'],
  ['🐧', 'Penguin', '50% faster stamina recovery'],
]
// -1 means undiscovered, 0 and 1 are hungry eggs, 2 is hatched.
export function restorePets(saved) {
  return species.map((_, i) =>
    [-1, 0, 1, 2].includes(saved?.[i]) ? saved[i] : -1,
  )
}
export function discover(pets, i) {
  if (pets[i] !== -1) return false
  pets[i] = 0
  return true
}
export function feed(pets, i, bag) {
  if (![0, 1].includes(pets[i])) return false
  const slot = bag[5] > 0 ? 5 : 13
  if (!(bag[slot] > 0)) return false
  bag[slot]--
  pets[i]++
  return true
}
export const bonusWood = (pets, count) => (pets[0] === 2 && count > 0 ? 1 : 0)
export const sharkLoss = (pets, loss) =>
  pets[1] === 2 ? Math.round(loss * 0.7) : loss
export const recovery = (pets) => (pets[2] === 2 ? 18 : 12)
