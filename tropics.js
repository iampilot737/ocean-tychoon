const legacy = {
  rocket: { 1: 6, 2: 8, 4: 8 },
  spark: { 3: 2, 1: 1 },
  melon: { 3: 3, 2: 1 },
  thorn: { 3: 2, 4: 1 },
}
export const retired = (s) => Object.hasOwn(legacy, s?.id)
export function refund(items) {
  const contents = {}
  for (const s of items.filter(retired))
    for (const [slot, n] of Object.entries(legacy[s.id]))
      contents[slot] =
        (contents[slot] || 0) +
        n * 2 ** ([2, 3, 4].includes(s.rank) ? s.rank - 1 : 0)
  return contents
}
