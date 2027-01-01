import { WEEKDAYS, addDays, kstWeekday } from '../utils/kst'

// 레다봇 시간표: 목요일부터 7일. 이 주부터는 10~24시를 1시간 칸으로 적는다(칸 번호 = 요일(목=0) × 24 + 시)
// 그 전 주는 하루를 2시간씩 12칸으로 나눈 번호(요일 × 12 + 그날의 칸)로 저장돼 있어 예전 방식 그대로 읽는다
export const PARTY_HOURLY_FROM = '2027-01-07'
// 보스는 40분이면 끝나도 시작부터 이만큼을 보스 시간으로 잡는다
export const PARTY_BOSS_HOURS = 2

// hours는 시간표에 적는 칸의 시작 시, starts는 보스를 시작할 수 있는 시, offsets는 그 시각에서 미룰 수 있는 분
interface PartyGrid { hourly: boolean, perDay: number, step: number, hours: number[], starts: number[], offsets: number[] }
const hoursFrom = (from: number, to: number, step: number) => Array.from({ length: (to - from) / step }, (_, i) => from + i * step)
const HOURLY: PartyGrid = { hourly: true, perDay: 24, step: 1, hours: hoursFrom(10, 24, 1), starts: hoursFrom(10, 23, 1), offsets: [0, 30] }
const LEGACY: PartyGrid = { hourly: false, perDay: 12, step: 2, hours: hoursFrom(0, 24, 2), starts: hoursFrom(0, 24, 2), offsets: [0, 30, 60, 90] }
export const partyGrid = (week: string) => (week >= PARTY_HOURLY_FROM ? HOURLY : LEGACY)

export const partySlot = (week: string, day: number, hour: number) => day * partyGrid(week).perDay + hour / partyGrid(week).step
export const partySlotDay = (week: string, slot: number) => Math.floor(slot / partyGrid(week).perDay)
export const partySlotHour = (week: string, slot: number) => (slot % partyGrid(week).perDay) * partyGrid(week).step
const weekSlots = (week: string, hours: number[]) => Array.from({ length: 7 }, (_, day) => hours.map(hour => partySlot(week, day, hour))).flat()
// 시간표에 적을 수 있는 칸 모두
export const partyCells = (week: string) => weekSlots(week, partyGrid(week).hours)
// 보스를 시작할 수 있는 칸 모두
export const partyStartSlots = (week: string) => weekSlots(week, partyGrid(week).starts)
// 보스가 차지하는 칸: 시작부터 2시간, 시작을 분 단위로 미뤘으면 한 칸 더 걸친다
export function partyBossCells(week: string, slot: number, offset = 0): number[] {
  const count = PARTY_BOSS_HOURS / partyGrid(week).step + (offset ? 1 : 0)
  return Array.from({ length: count }, (_, i) => slot + i)
}
// 2시간 칸 번호로 적어 둔 시간을 1시간 칸 번호로 푼다(10시 전은 버린다)
export function partyExpandLegacy(slots: number[]): number[] {
  return slots.flatMap((slot) => {
    const day = Math.floor(slot / LEGACY.perDay)
    const hour = (slot % LEGACY.perDay) * LEGACY.step
    return [hour, hour + 1].filter(h => h >= HOURLY.hours[0]!).map(h => day * HOURLY.perDay + h)
  })
}

// 지각 2회는 미참여 1회로 치고, 미참여가 3회면 멤버를 바꾼다
const PARTY_LATES_PER_ABSENT = 2
export const PARTY_ABSENT_MAX = 3
export const partyAbsentTotal = (late: number, absent: number) => absent + Math.floor(late / PARTY_LATES_PER_ABSENT)

// 시간표의 요일 머리 7개. fromDay(목=0)보다 앞선 요일은 받지 않는 날(off)
export function partyWeekDays(week: string, fromDay: number) {
  return Array.from({ length: 7 }, (_, d) => {
    const date = addDays(week, d)
    const weekday = kstWeekday(date)
    return { d, label: WEEKDAYS[weekday]!, date: Number(date.slice(8)), weekend: weekday === 0 || weekday === 6, off: d < fromDay }
  })
}

// 그날 고른 칸을 이어진 것끼리 묶어 "18~24시, …"로 적는다. 없으면 빈 글자
export function partyDayRanges(week: string, slots: number[], day: number): string {
  const { step } = partyGrid(week)
  const ranges: [number, number][] = []
  for (const slot of [...slots].sort((a, b) => a - b)) {
    if (partySlotDay(week, slot) !== day) continue
    const hour = partySlotHour(week, slot)
    const last = ranges.at(-1)
    if (last && last[1] === hour) last[1] = hour + step
    else ranges.push([hour, hour + step])
  }
  return ranges.map(([from, to]) => `${from}~${to}시`).join(', ')
}
