import type { ItemRow } from '#shared/types'
import { afterFee } from './meso'

// 스타포스·잠재를 기록대로 채우는 첫날. 그 전 날짜는 적어 둔 값을 그대로 둬서 보유 메소가 바뀌지 않게 한다
export const ENHANCE_RECORD_FROM = '2026-12-05'

export const itemSellNet = (row: ItemRow) => afterFee(row.sell, row.sellFee)
export const rowInvest = (row: ItemRow) => row.buy + row.scroll + row.starforce + row.potential

// 아직 안 판 장비는 손익이 정해지지 않았으니 판매가를 적은 줄만 손익에 넣는다
export const itemProfit = (row: ItemRow): number | null => (row.sell ? itemSellNet(row) - rowInvest(row) : null)

export function itemTotals(rows: ItemRow[]) {
  let buy = 0
  let scroll = 0
  let starforce = 0
  let potential = 0
  let sellGross = 0
  let sell = 0
  let net = 0
  let sold = 0
  for (const row of rows) {
    if (row.excluded) continue
    buy += row.buy
    scroll += row.scroll
    starforce += row.starforce
    potential += row.potential
    sellGross += row.sell
    sell += itemSellNet(row)
    const profit = itemProfit(row)
    if (profit === null) continue
    net += profit
    sold++
  }
  return { buy, scroll, starforce, potential, sellGross, sell, invest: buy + scroll + starforce + potential, net, sold }
}
