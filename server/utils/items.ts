import type { ObjectId } from 'mongodb'
import type { ItemIcon, ItemPurchase, ItemRow, ItemSheet } from '#shared/types'
import { DEFAULT_AUCTION_FEE } from '#shared/data/auction'
import { ENHANCE_RECORD_FROM } from '#shared/calc/items'
import type { RowReference } from './itemFlows'
import type { ItemRowDoc, ItemSheetDoc } from './mongo'

const TEXT_MAX = 40
const MAX_ORDER_IDS = 100

const fail = (message: string) => createError({ statusCode: 400, message })

export function parseMeso(value: unknown, label: string): number {
  if (value === null || value === undefined || value === '') return 0
  const n = Number(value)
  if (!Number.isSafeInteger(n) || n < 0 || n > MESO_MAX) throw fail(`${label}을(를) 0 이상의 숫자로 적어 주세요.`)
  return n
}

export const MAX_PURCHASES = 200
export const MAX_ROWS = 60

export function parsePurchases(value: unknown): ItemPurchase[] {
  if (!Array.isArray(value) || value.length > MAX_PURCHASES) throw fail(`구매 내역은 ${MAX_PURCHASES}건까지 적을 수 있어요.`)
  return (value as Record<string, unknown>[])
    .map((p) => {
      const amount = parseMeso(p?.amount, '금액')
      const copy = Math.min(parseMeso(p?.copy, '노작 값'), amount)
      return { date: parseDate(p?.date), amount, ...(copy && { copy }) }
    })
    .filter(p => p.amount > 0)
    .sort((a, b) => a.date.localeCompare(b.date))
}

// 키는 「넥슨 기록 id:몇 번째」. 기록 id가 96자라 넉넉히 받는다(짧게 막으면 저장이 버려져 값이 0으로 돌아간다)
const COPY_KEY = /^[\w-]{1,200}:\d{1,2}$/

// 노작 값 목록. 키는 서버가 내려준 ItemCopy.key 그대로 받는다
export function parseCopyPrices(value: unknown): { key: string, amount: number }[] {
  if (!Array.isArray(value) || value.length > MAX_PURCHASES) throw fail(`노작 값은 ${MAX_PURCHASES}개까지 적을 수 있어요.`)
  // 모르는 키를 조용히 버리면 저장된 줄 알았다가 값이 사라지므로 바로 알린다
  return (value as Record<string, unknown>[])
    .map((p) => {
      if (typeof p?.key !== 'string' || !COPY_KEY.test(p.key)) throw fail('노작 값을 저장하지 못했어요. 새로고침한 뒤 다시 적어 주세요.')
      return { key: p.key, amount: parseMeso(p?.amount, '노작 값') }
    })
    .filter(p => p.amount > 0)
}

export function parseText(value: unknown, label: string, required = true): string {
  const text = typeof value === 'string' ? value.trim().slice(0, TEXT_MAX) : ''
  if (required && !text) throw fail(`${label}을(를) 적어 주세요.`)
  return text
}

export function parseIdList(value: unknown): ObjectId[] {
  if (!Array.isArray(value) || !value.length || value.length > MAX_ORDER_IDS) throw fail('순서 정보가 올바르지 않아요.')
  return value.map(v => parseId(typeof v === 'string' ? v : undefined))
}

// 기록대로 셀 수 없는 줄(캐릭터 연결 없음, 같은 이름 줄이 여럿)은 직접 입력이다. 나머지는 「직접 입력하기」를 누르기 전까지 기록대로
export type ItemEnhanceKind = 'starforce' | 'potential'
export function enhanceManual(doc: ItemRowDoc, reference: RowReference | undefined, kind: ItemEnhanceKind): boolean {
  if (!reference || reference.shared) return true
  return doc[`${kind}Manual`] ?? false
}

// 기록대로인 줄의 강화 내역: 기록 첫날 전에 적어 둔 내역은 그대로, 그 뒤로는 날짜마다 기록으로 센 값(스타포스는 노작 값 포함)
export function recordEntries(reference: RowReference, stored: ItemPurchase[], kind: ItemEnhanceKind): ItemPurchase[] {
  const kept = stored.filter(e => e.date < ENHANCE_RECORD_FROM)
  const recorded = reference[`${kind}Days`].filter(d => d.date >= ENHANCE_RECORD_FROM).map((d) => {
    const copy = kind === 'starforce' ? reference.copies.reduce((n, c) => n + (c.date === d.date ? c.price ?? 0 : 0), 0) : 0
    return { date: d.date, amount: Math.round(d.amount), ...(copy && { copy }) }
  })
  return [...kept, ...recorded]
}

function toItemRow(doc: ItemRowDoc, reference: RowReference | undefined, known: Map<string, ItemIcon>): ItemRow {
  return {
    id: doc._id.toHexString(),
    part: doc.part,
    name: doc.name,
    // 직접 적은 장비는 아이콘이 없어서 사전에서 같은 이름을 찾아 붙인다
    icon: doc.icon ?? known.get(iconKey(doc.name))?.icon ?? null,
    buy: doc.buy,
    buyDate: doc.buyDate ?? null,
    scroll: doc.scroll ?? 0,
    scrollDate: doc.scrollDate ?? null,
    // 내역 없이 한 번에 적은 금액은 그 날짜의 한 건으로 본다
    purchases: doc.purchases ?? (doc.buy && doc.buyDate ? [{ date: doc.buyDate, amount: doc.buy }] : []),
    starforce: doc.starforce ?? 0,
    starforceDate: doc.starforceDate ?? null,
    potential: doc.potential ?? 0,
    potentialDate: doc.potentialDate ?? null,
    starforceEntries: doc.starforceEntries ?? (doc.starforce && doc.starforceDate ? [{ date: doc.starforceDate, amount: doc.starforce }] : []),
    potentialEntries: doc.potentialEntries ?? (doc.potential && doc.potentialDate ? [{ date: doc.potentialDate, amount: doc.potential }] : []),
    starforceManual: enhanceManual(doc, reference, 'starforce'),
    potentialManual: enhanceManual(doc, reference, 'potential'),
    sell: doc.sell,
    sellDate: doc.sellDate ?? null,
    sellFee: doc.sellFee ?? DEFAULT_AUCTION_FEE,
    memo: doc.memo,
    excluded: doc.excluded ?? false,
    level: doc.level ?? null,
    reference: reference ?? { shared: false, starforceDays: [], potentialDays: [], copies: [] },
  }
}

export function toItemSheet(doc: ItemSheetDoc, rows: ItemRowDoc[], references: Map<string, RowReference>, known: Map<string, ItemIcon>): ItemSheet {
  return {
    id: doc._id.toHexString(),
    title: doc.title,
    ocid: doc.ocid,
    characterName: doc.characterName,
    excluded: doc.excluded ?? false,
    rows: rows.filter(r => r.sheetId.equals(doc._id)).map(r => toItemRow(r, references.get(r._id.toHexString()), known)),
  }
}
