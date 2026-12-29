import type { ObjectId } from 'mongodb'
import type { ItemCopy, ItemFlow, ItemFlowKind, ItemFlowLine, ItemPurchase } from '#shared/types'
import { afterFee } from '#shared/calc/meso'
import { DEFAULT_AUCTION_FEE } from '#shared/data/auction'
import { ITEM_FLOW_LABELS } from '#shared/data/mesoEntries'
import type { ItemRowDoc, ItemSheetDoc } from './mongo'

// shared: 같은 캐릭터에 같은 이름 장비가 여러 줄이라 줄에 채우지 않고 그 이름으로 쓴 값만 참고로 담은 것(다른 줄에 이미 적은 날은 그만큼 뺀다). *Days: 날짜별 내역
export interface RowReference { shared: boolean, starforceDays: ItemPurchase[], potentialDays: ItemPurchase[], copies: ItemCopy[] }

// 강화 기록이 수백 건이라 비용 계산(eventMeso)에 쓰는 필드만 받는다
const REFERENCE_FIELDS = { _id: 0, kind: 1, character: 1, item: 1, at: 1, beforeStar: 1, beforeGrade: 1, itemLevel: 1, tool: 1, scroll: 1, superior: 1, protect: 1, eventDiscount: 1 }

// 구매일 이후 강화 기록으로 비용 참고값을 센다. 강화 기록 페이지와 같은 계산(MVP 할인·복구 메소 포함)이다
export async function rowReferences(userId: ObjectId, sheets: ItemSheetDoc[], rows: ItemRowDoc[], mvp: MvpTimeline): Promise<Map<string, RowReference>> {
  const characterOf = new Map(sheets.filter(s => s.characterName).map(s => [s._id.toHexString(), s.characterName!]))
  const linked = rows.filter(r => characterOf.has(r.sheetId.toHexString()))
  const result = new Map<string, RowReference>()
  if (!linked.length) return result

  // 닉네임을 바꿨으면 예전 이름으로 남은 기록도 지금 시트 이름으로 묶는다
  const { enhanceEvents, characters } = await useCollections()
  const currentOf = new Map<string, string>()
  const renamed = await characters.find({ ocid: { $in: sheets.flatMap(s => (s.ocid ? [s.ocid] : [])) }, pastNames: { $exists: true } }, { projection: { ocid: 1, pastNames: 1 } }).toArray()
  for (const doc of renamed) {
    const name = sheets.find(s => s.ocid === doc.ocid)?.characterName
    if (name) for (const past of doc.pastNames ?? []) currentOf.set(past, name)
  }
  const key = (character: string, item: string) => `${currentOf.get(character) ?? character}\n${item}`
  const rowKey = (row: ItemRowDoc) => key(characterOf.get(row.sheetId.toHexString())!, row.name)
  const rowsByKey = Map.groupBy(linked, rowKey)
  // 같은 이름 줄 중 레벨을 아는 줄이 하나라도 있으면 그 레벨을 쓴다
  const levelOf = new Map<string, number | null>()
  for (const r of linked) levelOf.set(r.name, levelOf.get(r.name) ?? r.level ?? null)
  const match = { character: { $in: [...new Set([...characterOf.values(), ...currentOf.keys()])] }, item: { $in: [...new Set(linked.map(r => r.name))] } }

  const [docs, restores] = await Promise.all([
    enhanceEvents.find({ userId, kind: { $in: ['starforce', 'potential'] }, ...match }, { projection: REFERENCE_FIELDS }).toArray(),
    restoresOf(userId, match, item => levelOf.get(item) ?? null),
  ])
  const byItem = Map.groupBy(docs, d => key(d.character, d.item))
  const restoresByItem = Map.groupBy(restores, r => key(r.character, r.item))

  // 줄에 직접 적어 둔 강화 내역의 날짜별 합
  const enteredOf = (row: ItemRowDoc, kind: 'starforce' | 'potential') => {
    const days = new Map<string, number>()
    const date = row[`${kind}Date`]
    const entries = row[`${kind}Entries`] ?? (row[kind] && date ? [{ date, amount: row[kind] }] : [])
    for (const e of entries) days.set(e.date, (days.get(e.date) ?? 0) + e.amount)
    return days
  }

  for (const row of linked) {
    // 같은 이름이 여러 줄이면 어느 줄에 쓴 건지 몰라 줄에 채우진 않고, 그 이름 전체로 쓴 값만 참고로 내려 준다(구매일로 자르지 않고 노작 칸도 없다)
    const shared = rowsByKey.get(rowKey(row))!.length > 1
    const since = !shared && row.buyDate ? kstDayStart(row.buyDate) : null
    const starforceDays = new Map<string, number>()
    const potentialDays = new Map<string, number>()
    const add = (days: Map<string, number>, at: Date, meso: number) => {
      if (meso) days.set(kstDateOf(at), (days.get(kstDateOf(at)) ?? 0) + meso)
    }
    for (const doc of byItem.get(rowKey(row)) ?? []) {
      if (since && doc.at < since) continue
      add(doc.kind === 'starforce' ? starforceDays : potentialDays, doc.at, eventMeso(doc, row.level ?? levelOf.get(row.name) ?? null, mvp.at(doc.at)) ?? 0)
    }
    const prices = new Map((row.copyPrices ?? []).map(p => [p.key, p.amount]))
    const copies: ItemCopy[] = []
    for (const r of restoresByItem.get(rowKey(row)) ?? []) {
      if (since && r.at < since) continue
      add(starforceDays, r.at, r.restore.fee)
      if (shared) continue
      // 복구에 쓴 노작마다 한 칸. 노작은 살 때마다 값이 달라 하나씩 적는다
      for (let i = 0; i < r.restore.copies; i++) {
        const key = `${r.eventId}:${i}`
        const price = prices.get(key) ?? null
        copies.push({ key, date: kstDateOf(r.at), star: r.star, to: r.restore.to, price })
        if (price) add(starforceDays, r.at, price)
      }
    }
    // 같은 이름의 다른 줄에 이미 적은 날은 그 금액만큼 빼서, 한 번 넣은 기록이 다른 줄에 또 뜨지 않게 한다
    const others = shared ? rowsByKey.get(rowKey(row))!.filter(r => !r._id.equals(row._id)) : []
    const list = (days: Map<string, number>, kind: 'starforce' | 'potential') => {
      const taken = others.map(r => enteredOf(r, kind))
      return [...days]
        .map(([date, amount]) => ({ date, amount: Math.round(amount) - taken.reduce((n, t) => n + (t.get(date) ?? 0), 0) }))
        .filter(d => d.amount > 0)
        .sort((a, b) => a.date.localeCompare(b.date))
    }
    result.set(row._id.toHexString(), { shared, starforceDays: list(starforceDays, 'starforce'), potentialDays: list(potentialDays, 'potential'), copies: copies.sort((a, b) => a.date.localeCompare(b.date)) })
  }
  return result
}

// 장비 결산에 적은 금액 한 건(종류별)
export interface ItemFlowEvent {
  date: string
  kind: ItemFlowKind
  rowId: string
  name: string
  icon: string | null
  amount: number
  // 장비 결산엔 날짜만 있어서, 그 줄을 같은 날 만들었으면 만든 시각을 쓴다
  at: number | null
}

// 참고값이 아닌 직접 적은 값만 쓰고, 가계부 미반영 시트와 제외한 줄은 뺀다
export async function itemFlowEvents(userId: ObjectId, range: { from?: string, to?: string }): Promise<ItemFlowEvent[]> {
  const { itemSheets, itemRows } = await useCollections()
  const [excludedSheets, allRows] = await Promise.all([
    itemSheets.find({ userId, excluded: true }, { projection: { _id: 1 } }).toArray(),
    itemRows.find({ userId, excluded: { $ne: true } }).toArray(),
  ])
  const skip = new Set(excludedSheets.map(s => s._id.toHexString()))
  const rows = allRows.filter(r => !skip.has(r.sheetId.toHexString()))

  const inRange = (date: string | null | undefined): date is string => !!date && (!range.from || date >= range.from) && (!range.to || date <= range.to)
  const events: ItemFlowEvent[] = []
  const push = (date: string, kind: ItemFlowEvent['kind'], row: ItemRowDoc, amount: number) => {
    const created = row._id.getTimestamp()
    if (amount) events.push({ date, kind, rowId: row._id.toHexString(), name: row.name, icon: row.icon ?? null, amount, at: kstDateOf(created) === date ? created.getTime() : null })
  }
  for (const row of rows) {
    if (row.purchases?.length) {
      for (const p of row.purchases) if (inRange(p.date)) push(p.date, 'buy', row, -p.amount)
    }
    else if (row.buy && inRange(row.buyDate)) push(row.buyDate, 'buy', row, -row.buy)
    if (row.scroll && inRange(row.scrollDate)) push(row.scrollDate, 'scroll', row, -row.scroll)
    for (const [kind, entries, total, date] of [['starforce', row.starforceEntries, row.starforce, row.starforceDate], ['potential', row.potentialEntries, row.potential, row.potentialDate]] as const) {
      if (entries?.length) {
        for (const e of entries) if (inRange(e.date)) push(e.date, kind, row, -e.amount)
      }
      else if (total && inRange(date)) push(date, kind, row, -total)
    }
    if (row.sell && inRange(row.sellDate)) push(row.sellDate, 'sell', row, afterFee(row.sell, row.sellFee ?? DEFAULT_AUCTION_FEE))
  }
  return events.sort((a, b) => a.date.localeCompare(b.date))
}

// 직접 적은 장비 줄은 아이콘이 없을 수 있어 아이콘 사전에서 같은 이름을 찾는다
export async function withItemIcons<T extends { name: string, icon: string | null }>(events: T[]): Promise<T[]> {
  const known = await lookupItems(events.filter(e => !e.icon).map(e => e.name))
  return events.map(e => (e.icon ? e : { ...e, icon: known.get(iconKey(e.name))?.icon ?? null }))
}

export async function itemFlows(userId: ObjectId, range: { from?: string, to?: string }): Promise<ItemFlow[]> {
  return sumItemFlows(await itemFlowEvents(userId, range))
}

// 같은 장비(같은 줄)가 같은 날 구매·강화·판매로 나뉜 건을 한 줄로 합친다. 종류는 장비 결산 칸 순서대로
const KIND_ORDER = Object.keys(ITEM_FLOW_LABELS) as ItemFlowKind[]
export function mergeItemEvents(events: ItemFlowEvent[]): (ItemFlowLine & { at: number | null })[] {
  return [...Map.groupBy(events, e => `${e.date}|${e.rowId}`).values()].map((list) => {
    const first = list[0]!
    const parts = KIND_ORDER.flatMap((kind) => {
      const amount = list.reduce((n, e) => n + (e.kind === kind ? e.amount : 0), 0)
      return amount ? [{ kind, amount }] : []
    })
    return { date: first.date, name: first.name, icon: first.icon, amount: parts.reduce((n, p) => n + p.amount, 0), parts, at: list.reduce<number | null>((at, e) => (e.at === null ? at : Math.max(at ?? 0, e.at)), null) }
  })
}

export function sumItemFlows(events: Pick<ItemFlowEvent, 'date' | 'kind' | 'amount'>[]): ItemFlow[] {
  const days = new Map<string, ItemFlow>()
  for (const e of events) {
    const day = days.get(e.date) ?? days.set(e.date, { date: e.date, bought: 0, enhanced: 0, earned: 0 }).get(e.date)!
    if (e.kind === 'buy') day.bought -= e.amount
    else if (e.kind === 'sell') day.earned += e.amount
    else day.enhanced -= e.amount
  }
  return [...days.values()].sort((a, b) => a.date.localeCompare(b.date))
}
