import type { LedgerResponse } from '#shared/types'
import { afterFee } from '#shared/calc/meso'
import { DEFAULT_AUCTION_FEE } from '#shared/data/auction'
import { bossPeriod } from '#shared/data/bosses'
import { FRAGMENT_ITEM, FRAGMENT_STOCK_FROM } from '#shared/data/mesoEntries'

const MONTH_PATTERN = /^\d{4}-\d{2}$/

export default defineEventHandler(async (event): Promise<LedgerResponse> => {
  const user = requireUser(event)
  const query = getQuery(event).month
  const month = typeof query === 'string' && MONTH_PATTERN.test(query) && realDate(`${query}-01`) ? query : kstToday().slice(0, 7)
  // 이번 주 요약은 목요일부터 세므로 달 앞뒤로 걸친 주까지 받는다
  const from = bossPeriod('weekly', `${month}-01`)
  const to = addDays(`${month}-01`, 37)
  const range = { $gte: from, $lte: to }

  const { hunts, bossClears, dropSales, mesoEntries, fragmentUses } = await useCollections()
  const fragmentSold = { userId: user._id, type: 'auction-sell' as const, item: FRAGMENT_ITEM.name, count: { $gt: 0 } }
  const stock = { date: { $gte: FRAGMENT_STOCK_FROM } }
  const sumOf = (match: object, field: string) => [{ $match: match }, { $group: { _id: null, n: { $sum: field } } }]
  const [huntDocs, clearDocs, itemEvents, saleDocs, entryDocs, lastSale, lastEntry, gained, soldOld, soldNew, used, useDocs] = await Promise.all([
    hunts.find({ userId: user._id, date: range }).sort({ date: 1, createdAt: 1 }).toArray(),
    bossClears.find({ userId: user._id, date: range }).sort({ date: 1 }).toArray(),
    itemFlowEvents(user._id, { from, to }),
    dropSales.find({ userId: user._id, date: range }).sort({ date: 1, createdAt: 1 }).toArray(),
    mesoEntries.find({ userId: user._id, date: range }).sort({ date: 1, createdAt: 1 }).toArray(),
    dropSales.find({ userId: user._id }).sort({ date: -1, createdAt: -1 }).limit(1).next(),
    mesoEntries.find(fragmentSold).sort({ date: -1, createdAt: -1 }).limit(1).next(),
    hunts.aggregate<{ n: number }>(sumOf({ userId: user._id, ...stock }, '$fragments')).next(),
    dropSales.aggregate<{ n: number }>(sumOf({ userId: user._id, ...stock }, '$count')).next(),
    mesoEntries.aggregate<{ n: number }>(sumOf({ ...fragmentSold, ...stock }, '$count')).next(),
    fragmentUses.aggregate<{ n: number }>(sumOf({ userId: user._id, ...stock }, '$count')).next(),
    fragmentUses.find({ userId: user._id, date: range }).sort({ date: 1, createdAt: 1 }).toArray(),
  ])
  // 조각 시세: 예전 조각 판매 기록과 직접 등록한 조각 판매 중 더 최근 것의 개당 받은 메소
  const oldPrice = lastSale ? { date: lastSale.date, price: afterFee(lastSale.unitPrice, lastSale.fee) } : null
  const newPrice = lastEntry ? { date: lastEntry.date, price: Math.floor(afterFee(lastEntry.amount, lastEntry.fee ?? DEFAULT_AUCTION_FEE) / lastEntry.count!) } : null
  const latest = newPrice && (!oldPrice || newPrice.date >= oldPrice.date) ? newPrice : oldPrice

  return {
    month,
    fragments: {
      price: latest?.price ?? null,
      // 사서 판 조각이 있으면 판 수가 더 많을 수 있다
      left: Math.max(0, (gained?.n ?? 0) - (soldOld?.n ?? 0) - (soldNew?.n ?? 0) - (used?.n ?? 0)),
    },
    hunts: huntDocs.map(toHuntEntry),
    clears: clearDocs.map(toBossClear),
    items: sumItemFlows(itemEvents),
    itemLines: mergeItemEvents(await withItemIcons(itemEvents)).map(({ at: _at, ...line }) => line),
    sales: saleDocs.map(toDropSale),
    entries: await toMesoEntries(entryDocs),
    fragmentUses: useDocs.map(d => ({ id: d._id.toHexString(), date: d.date, count: d.count, memo: d.memo })),
  }
})
