import type { HuntDrops, ItemFlowLine, LedgerResponse } from '#shared/types'
import { DIFFICULTY_LABELS, findBoss, type BossDifficulty } from '#shared/data/bosses'
import type { DropSet } from '#shared/data/bossDrops'
import { findMesoEntryType, ITEM_FLOW_LABELS } from '#shared/data/mesoEntries'

export const BOSS_HUES: Record<string, number> = {
  kaling: 350,
  jupiter: 45,
  adversary: 0,
  kalos: 200,
  baldrix: 25,
  bellona: 320,
  star: 270,
  limbo: 180,
  seren: 50,
  lotus: 210,
  hilla: 300,
  dunkel: 15,
  will: 240,
  slime: 140,
  dusk: 160,
  lucid: 285,
  damien: 5,
  papulatus: 100,
  vellum: 120,
  magnus: 30,
  pierre: 330,
  banban: 260,
  queen: 340,
  zakum: 20,
  blackmage: 275,
}

export const DROP_SET_TONES: Record<DropSet, string> = {
  '광휘': '#ffd36b',
  '칠흑': '#b07cff',
  '연마석': '#7fd99a',
  '시드링': '#ff8fb1',
  '여명': '#ffb36b',
  '보스 장신구': '#7fb2ff',
  '기타': '#c9b6ff',
}

export function bossLabel(bossId: string, difficulty: string): string {
  return `${DIFFICULTY_LABELS[difficulty as BossDifficulty] ?? ''} ${findBoss(bossId)?.name ?? bossId}`.trim()
}

export const HUNT_DROPS: { key: keyof HuntDrops, label: string, short: string, color: string }[] = [
  { key: 'fragments', label: '솔 에르다 조각', short: '조각', color: '#b79cff' },
  { key: 'traces', label: '주문의 흔적', short: '주흔', color: '#7fb2ff' },
]

export const DIFFICULTY_COLORS: Record<BossDifficulty, string> = {
  easy: '#8fd18f',
  normal: '#7fb2ff',
  hard: '#ff8a7a',
  chaos: '#c58bff',
  extreme: '#ffd36b',
}

// 일요일부터 시작하고 앞뒤 빈칸은 null로 채운다
export function calendarCells(month: string): (string | null)[] {
  const [y, m] = month.split('-').map(Number)
  const first = new Date(Date.UTC(y!, m! - 1, 1))
  const last = new Date(Date.UTC(y!, m!, 0)).getUTCDate()
  const cells: (string | null)[] = Array.from({ length: first.getUTCDay() }, () => null)
  for (let d = 1; d <= last; d++) cells.push(`${month}-${String(d).padStart(2, '0')}`)
  while (cells.length % 7) cells.push(null)
  return cells
}

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number)
  return new Date(Date.UTC(y!, m! - 1 + delta, 1)).toISOString().slice(0, 7)
}

export function formatMonth(month: string): string {
  const [y, m] = month.split('-')
  return `${y}년 ${Number(m)}월`
}

// 받은 가계부 목록은 달 앞뒤로 걸친 주까지 들어 있어서, 달·주·날 범위로 잘라 쓴다
export function ledgerBetween(data: LedgerResponse | null | undefined, from: string, to: string) {
  const cut = <T extends { date: string }>(list: T[] | undefined) => (list ?? []).filter(x => x.date >= from && x.date <= to)
  return { hunts: cut(data?.hunts), clears: cut(data?.clears), items: cut(data?.items), itemLines: cut(data?.itemLines), sales: cut(data?.sales), entries: cut(data?.entries), fragmentUses: cut(data?.fragmentUses) }
}
// 그달 1일~말일과, 목요일에 시작하는 그 주
export function ledgerRanges(month: string, weekStart: string): Record<'month' | 'week', [string, string]> {
  return { month: [`${month}-01`, addDays(`${shiftMonth(month, 1)}-01`, -1)], week: [weekStart, addDays(weekStart, 6)] }
}

export const mesoEntryLabel = (type: string) => findMesoEntryType(type)?.label ?? '직접 등록'

// 장비 한 줄에 든 종류 이름들(구매 · 잠재)
export const itemPartLabels = (line: ItemFlowLine) => line.parts.map(p => ITEM_FLOW_LABELS[p.kind]).join(' · ')
// 장비 한 줄의 덧말: 종류가 하나면 그 이름만, 여러 개면 종류마다 금액까지(구매 -12억 · 잠재 -12.4억)
export const itemPartsText = (line: ItemFlowLine) => (line.parts.length > 1 ? line.parts.map(p => `${ITEM_FLOW_LABELS[p.kind]} ${formatSigned(p.amount, formatShortNumber)}`).join(' · ') : ITEM_FLOW_LABELS[line.parts[0]!.kind])
