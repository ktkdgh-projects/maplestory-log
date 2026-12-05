import type { ItemsResponse } from '#shared/types'
import type { ItemRowDoc } from '../../utils/mongo'

export default defineEventHandler(async (event): Promise<ItemsResponse> => {
  const user = requireUser(event)
  const { itemSheets, itemRows } = await useCollections()
  const [sheets, rows] = await Promise.all([
    itemSheets.find({ userId: user._id }).sort({ order: 1, createdAt: 1 }).toArray(),
    itemRows.find({ userId: user._id }).sort({ order: 1 }).toArray(),
  ])
  const [references, icons] = await Promise.all([
    rowReferences(user._id, sheets, rows, mvpTimeline(user)),
    lookupItems(rows.filter(r => !r.icon).map(r => r.name)),
  ])
  const synced = new Set<ItemRowDoc>()
  for (const row of rows) {
    const reference = references.get(row._id.toHexString())
    if (!reference) continue
    for (const kind of ['starforce', 'potential'] as const) {
      if (enhanceManual(row, reference, kind)) continue
      // 예전에 금액만 적어 둔 줄은 그 날짜의 한 건으로 본다
      const stored = row[`${kind}Entries`] ?? (row[kind] && row[`${kind}Date`] ? [{ date: row[`${kind}Date`]!, amount: row[kind]! }] : [])
      const entries = recordEntries(reference, stored, kind)
      if (JSON.stringify(entries) === JSON.stringify(stored)) continue
      row[`${kind}Entries`] = entries
      row[kind] = entries.reduce((n, e) => n + e.amount, 0)
      row[`${kind}Date`] = entries.at(-1)?.date ?? null
      synced.add(row)
    }
  }
  if (synced.size) {
    await itemRows.bulkWrite([...synced].map(r => ({
      updateOne: {
        filter: { _id: r._id, userId: user._id },
        update: { $set: { starforceEntries: r.starforceEntries ?? [], starforce: r.starforce ?? 0, starforceDate: r.starforceDate ?? null, potentialEntries: r.potentialEntries ?? [], potential: r.potential ?? 0, potentialDate: r.potentialDate ?? null } },
      },
    })))
  }
  return { sheets: sheets.map(s => toItemSheet(s, rows, references, icons)) }
})
