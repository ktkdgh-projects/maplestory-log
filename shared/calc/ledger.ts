import type { BossClear, DropSale, HuntDrops, HuntEntry, ItemFlow, MesoEntry } from '#shared/types'
import { findBoss } from '#shared/data/bosses'
import { FRAGMENT_ITEM } from '#shared/data/mesoEntries'
import { clearMeso, lootMeso } from './boss'
import { dropSaleNet, mesoEntryDelta } from './meso'

const HUNT_DROP_KEYS: (keyof HuntDrops)[] = ['fragments', 'traces']

export interface LedgerDay extends HuntDrops {
  huntMeso: number
  bossMeso: number
  // bossMeso 중 물욕템을 판 금액. 나머지가 결정석
  bossLoot: number
  // clears 중 월간 보스(검은 마법사) 수
  monthlyClears: number
  saleMeso: number
  // 장비 결산에서 넘어온 지출: 구매 + 강화. itemSpent는 둘의 합
  itemBought: number
  itemEnhanced: number
  itemSpent: number
  itemEarned: number
  // 직접 등록한 지출·수입
  entryIn: number
  entryOut: number
  minutes: number
  hunts: number
  clears: number
  loot: string[]
}

const emptyDay = (): LedgerDay => ({ huntMeso: 0, bossMeso: 0, bossLoot: 0, monthlyClears: 0, saleMeso: 0, itemBought: 0, itemEnhanced: 0, itemSpent: 0, itemEarned: 0, entryIn: 0, entryOut: 0, minutes: 0, hunts: 0, clears: 0, loot: [], fragments: 0, traces: 0 })

export const dayIncome = (d: LedgerDay) => d.huntMeso + d.bossMeso + d.saleMeso + d.itemEarned + d.entryIn
export const dayNet = (d: LedgerDay) => dayIncome(d) - d.itemSpent - d.entryOut

export function summarizeLedger(hunts: HuntEntry[], clears: BossClear[], items: ItemFlow[] = [], sales: DropSale[] = [], entries: MesoEntry[] = []) {
  const days = new Map<string, LedgerDay>()
  const total = emptyDay()
  const day = (date: string) => days.get(date) ?? days.set(date, emptyDay()).get(date)!
  for (const h of hunts) {
    for (const target of [day(h.date), total]) {
      target.huntMeso += h.meso
      target.minutes += h.minutes ?? 0
      target.hunts++
      for (const key of HUNT_DROP_KEYS) target[key] += h[key]
    }
  }
  for (const c of clears) {
    for (const target of [day(c.date), total]) {
      target.bossMeso += clearMeso(c)
      target.bossLoot += lootMeso(c)
      if (findBoss(c.bossId)?.cycle === 'monthly') target.monthlyClears++
      target.clears++
      target.loot.push(...c.loot.map(l => l.item))
    }
  }
  for (const s of sales) {
    for (const target of [day(s.date), total]) {
      target.saleMeso += dropSaleNet(s)
    }
  }
  for (const i of items) {
    for (const target of [day(i.date), total]) {
      target.itemBought += i.bought
      target.itemEnhanced += i.enhanced
      target.itemSpent += i.bought + i.enhanced
      target.itemEarned += i.earned
    }
  }
  for (const e of entries) {
    const delta = mesoEntryDelta(e)
    for (const target of [day(e.date), total]) {
      if (delta >= 0) target.entryIn += delta
      else target.entryOut -= delta
    }
  }
  return { days, total }
}

// 판 조각 수와 받은 메소: 예전 조각 판매 기록과 직접 등록한 경매장 판매(조각)를 합친다
export function fragmentSales(sales: DropSale[], entries: MesoEntry[]): { count: number, meso: number } {
  const sold = { count: 0, meso: 0 }
  for (const s of sales) {
    sold.count += s.count
    sold.meso += dropSaleNet(s)
  }
  for (const e of entries) {
    if (e.type !== 'auction-sell' || e.item !== FRAGMENT_ITEM.name) continue
    sold.count += e.count ?? 0
    sold.meso += mesoEntryDelta(e)
  }
  return sold
}

// 먹은 조각을 최근 판 값(수수료 뺀 개당 메소)으로 환산한다. 판 적이 없으면 0
export const fragmentWorth = (count: number, price: number | null | undefined) => count * (price ?? 0)

export function mesoPerHour(meso: number, minutes: number): number | null {
  return minutes ? Math.round((meso / minutes) * 60) : null
}
