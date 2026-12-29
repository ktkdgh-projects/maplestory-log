import type { CashGoal, CashGoalEntry } from '#shared/types'

const DAY_MS = 86_400_000
const dayNo = (date: string) => Date.parse(`${date}T00:00:00Z`) / DAY_MS
const dateOf = (no: number) => new Date(no * DAY_MS).toISOString().slice(0, 10)
// 그 날이 든 주(목~수)의 목요일. 1970-01-01이 목요일이라 7로 나눠 떨어지는 날이 목요일이다
const weekNo = (no: number) => Math.floor(no / 7) * 7

// 주는 날이 더 많이 든 달에 넣는다(그 주 일요일의 달). 12/31(목)~1/6(수)은 1월이다
export const cashMonthKey = (date: string) => dateOf(weekNo(dayNo(date)) + 3).slice(0, 7)

// 메소 판매로 받은 현금은 더하고, 메소 구매에 쓴 현금은 뺀다
export const cashDelta = (e: CashGoalEntry) => (e.type === 'meso-sell' ? e.cash : -e.cash)

// 목표에 세는 기록인지: 기간 안이거나, 시작 전 기록 중 넣기로 한 것
export const cashGoalCounts = (goal: CashGoal, e: CashGoalEntry) => (e.date >= goal.from ? e.date <= goal.to : !!goal.include?.includes(e.id))

// weeks: 그 달에 든 주 수(4~5). quota: 그 달에 채울 돈. last: 그 달 마지막 주의 수요일
export interface CashGoalMonth { key: string, year: number, month: number, weeks: number, quota: number, saved: number, left: number, ratio: number, hit: boolean, last: string, state: 'past' | 'now' | 'future' }

// 환전 목표 진행. 기간을 주(목~수)로 세고 주를 달로 묶어, 달마다 「남은 돈 ÷ 남은 주 × 그 달 주 수」를 채울 돈으로 잡는다(밀리거나 앞선 돈은 뒤 달들에 고르게 나뉜다)
export function cashGoalProgress(goal: CashGoal, entries: CashGoalEntry[], today: string) {
  const counted = entries.filter(e => cashGoalCounts(goal, e))
  const sumOf = (list: CashGoalEntry[]) => list.reduce((n, e) => n + cashDelta(e), 0)
  const saved = sumOf(counted)
  // 시작 전에 판 것을 넣었으면 어느 달에도 넣지 않고 미리 모은 돈으로 센다
  const early = sumOf(counted.filter(e => e.date < goal.from))
  const inGoal = counted.filter(e => e.date >= goal.from)

  const weeksOf = new Map<string, { weeks: number, last: number }>()
  for (let week = weekNo(dayNo(goal.from)); week <= dayNo(goal.to); week += 7) {
    const key = dateOf(week + 3).slice(0, 7)
    weeksOf.set(key, { weeks: (weeksOf.get(key)?.weeks ?? 0) + 1, last: week + 6 })
  }
  let weeksLeft = [...weeksOf.values()].reduce((n, m) => n + m.weeks, 0)

  const thisMonth = cashMonthKey(today)
  const months: CashGoalMonth[] = []
  let before = early
  for (const [key, { weeks, last }] of weeksOf) {
    const monthSaved = sumOf(inGoal.filter(e => cashMonthKey(e.date) === key))
    const quota = Math.max(0, Math.round((goal.target - before) * weeks / weeksLeft))
    months.push({
      key,
      year: Number(key.slice(0, 4)),
      month: Number(key.slice(5)),
      weeks,
      quota,
      saved: monthSaved,
      left: Math.max(0, quota - monthSaved),
      ratio: quota ? Math.min(1, Math.max(0, monthSaved / quota)) : 1,
      hit: monthSaved >= quota,
      last: dateOf(last),
      state: key < thisMonth ? 'past' : key === thisMonth ? 'now' : 'future',
    })
    // 지난 달은 실제로 모은 돈, 이번 달부터는 채울 돈을 채운다고 보고 뒤 달을 잡는다
    before += key < thisMonth ? monthSaved : Math.max(monthSaved, quota)
    weeksLeft -= weeks
  }

  // 지금 채울 달: 이번 달, 아직 시작 전이면 첫 달. 기간이 끝났으면 없다
  const current = months.find(m => m.state !== 'past') ?? null
  const week = weekNo(dayNo(today))
  // 그 달에서 아직 남은 주(이번 주 포함)
  const weeksToGo = current ? Math.min(current.weeks, (dayNo(current.last) - week + 1) / 7) : 0
  return {
    saved,
    left: Math.max(0, goal.target - saved),
    ratio: goal.target ? Math.min(1, Math.max(0, saved / goal.target)) : 0,
    months,
    current,
    week: sumOf(counted.filter(e => weekNo(dayNo(e.date)) === week)),
    weekNeed: current ? Math.round(current.left / Math.max(1, weeksToGo)) : 0,
  }
}
