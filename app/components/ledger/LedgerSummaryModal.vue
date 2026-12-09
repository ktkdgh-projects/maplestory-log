<script setup lang="ts">
import type { BossClear, DropSale, FragmentInfo, FragmentUse, HuntEntry, ItemFlow, ItemFlowLine, MesoEntry } from '#shared/types'
import { ITEM_FLOW_LABELS } from '#shared/data/mesoEntries'
import { dayIncome, dayNet, fragmentSales, mesoPerHour, summarizeLedger, type LedgerDay } from '#shared/calc/ledger'
import { dropSaleNet, mesoEntryDelta } from '#shared/calc/meso'
import { clearMeso } from '#shared/calc/boss'
import { bossPeriod } from '#shared/data/bosses'

export type LedgerSummaryKind = 'net' | 'hunt' | 'boss' | 'item'
export interface LedgerPart { hunts: HuntEntry[], clears: BossClear[], items: ItemFlow[], itemLines: ItemFlowLine[], sales: DropSale[], entries: MesoEntry[], fragmentUses: FragmentUse[] }
type Scope = 'month' | 'week'
type Tone = 'gain' | 'loss' | ''

// 위 카드 하나를 누르면 그 종류만 정리해서 보여 준다. 그달과 이번 주(고른 날이 든 주)는 위 두 칸으로 바꾸고, 바꿔도 칸 높이는 같다
const props = defineProps<{ kind: LedgerSummaryKind, month: string, weekLabel: string, parts: Record<Scope, LedgerPart>, ranges: Record<Scope, [string, string]>, fragments: FragmentInfo | null }>()
const open = defineModel<boolean>({ required: true })
const scope = ref<Scope>('month')

const plus = (n: number) => (n ? `+${formatKoreanNumber(n)}` : '0')
const minus = (n: number) => (n ? `-${formatKoreanNumber(n)}` : '0')
const count = (n: number, unit: string) => `${n.toLocaleString('ko-KR')}${unit}`
// 나눠서 나온 값은 만 아래를 버려 짧게 적는다
const rounded = (n: number) => formatKoreanNumber(floorMeso(n))
const toneOf = (n: number): Tone => (n < 0 ? 'loss' : n > 0 ? 'gain' : '')

const GAIN = 'var(--gain)'
const LOSS = 'var(--loss)'
// 막대·강조는 종류마다 색을 나누지 않고 강조 색 하나로 그린다
const GOLD = 'var(--gold)'
const FRAGMENT_ICON = '/icons/sol-erda-fragment.png'

interface Term { label: string, text: string, c: string }
interface Bar { label: string, c: string, amount: number, text: string }
// 타임라인 한 줄: 그림(없으면 mark 글자) · 이름 · 꼬리표와 덧말 · 메모 · 금액(delta)
interface Row { date: string, delta: number, icon: string | null, mark: string, title: string, tag: string, detail: string, memo: string }
interface View {
  title: string
  tone: string
  value: string
  loss: boolean
  // 「번 돈 − 쓴 돈 = 순수익」처럼 세 칸으로 적는 식. op는 앞 두 칸 사이 기호
  terms: [Term, Term, Term]
  op: '+' | '−'
  boxes: [string, string][]
  bars: Bar[]
  // 막대마다 label이 있으면 그 이름을 막대 아래에 적는다(보스는 주·캐릭터별). 없으면 날짜별
  chart: { title: string, unit: string, days: { date: string, value: number, label?: string }[] }
  log: { title: string, total: string, empty: string, rows: Row[] }
  link: { to: string, label: string } | null
}

function datesOf([from, to]: [string, string]): string[] {
  const dates: string[] = []
  for (let d = from; d <= to; d = addDays(d, 1)) dates.push(d)
  return dates
}
// 같은 이름끼리 묶어 금액이 큰 순서로
function grouped<T>(list: T[], key: (x: T) => string, amount: (x: T) => number) {
  return [...Map.groupBy(list, key)].map(([name, items]) => ({ name, items, amount: items.reduce((n, x) => n + amount(x), 0) })).sort((a, b) => b.amount - a.amount)
}

function build(scopeKey: Scope): View {
  const part = props.parts[scopeKey]
  const { days, total: v } = summarizeLedger(part.hunts, part.clears, part.items, part.sales, part.entries)
  const sold = fragmentSales(part.sales, part.entries)
  const series = (pick: (d: LedgerDay) => number) => datesOf(props.ranges[scopeKey]).map(date => ({ date, value: days.has(date) ? pick(days.get(date)!) : 0 }))
  const gain = (label: string, c: string, amount: number): Bar => ({ label, c, amount, text: plus(amount) })
  const cost = (label: string, c: string, amount: number): Bar => ({ label, c, amount, text: minus(amount) })

  if (props.kind === 'hunt') {
    const sojaebi = v.minutes / SOJAEBI_MINUTES
    return {
      title: '사냥', tone: GOLD, value: plus(v.huntMeso + sold.meso), loss: false, op: '+', link: null,
      terms: [{ label: '사냥 메소', text: plus(v.huntMeso), c: GOLD }, { label: `조각 판매 ${count(sold.count, '개')}`, text: plus(sold.meso), c: GOLD }, { label: '사냥 수입', text: plus(v.huntMeso + sold.meso), c: GOLD }],
      boxes: [['소재비', count(sojaebi, '개')], ['시간당', rounded(mesoPerHour(v.huntMeso, v.minutes) ?? 0)], ['소재 1개당', sojaebi ? rounded(v.huntMeso / sojaebi) : '-'], ['주문의 흔적', count(v.traces, '개')]],
      bars: [],
      chart: { title: '날짜별 사냥 메소', unit: '날', days: series(d => d.huntMeso) },
      log: {
        title: '사냥 기록', total: count(part.hunts.length, '번'), empty: '사냥 기록이 없어요',
        rows: part.hunts.map(h => ({
          date: h.date, delta: h.meso, icon: null, mark: (h.memo ?? '사냥').slice(0, 1), title: h.memo ?? '사냥',
          tag: h.minutes ? formatHuntTime(h.minutes) : '시간 안 적음',
          detail: [h.minutes ? `시간당 ${rounded(mesoPerHour(h.meso, h.minutes) ?? 0)}` : '', h.fragments ? `조각 ${count(h.fragments, '개')}` : '', h.traces ? `주흔 ${count(h.traces, '개')}` : ''].filter(Boolean).join(' · '),
          memo: '',
        })),
      },
    }
  }

  if (props.kind === 'boss') {
    const loot = part.clears.flatMap(c => c.loot)
    // 주간 보스는 일주일에 한 번이라 날짜가 아니라 주(목요일 시작)로 묶는다. 한 주만 볼 때는 캐릭터별로
    const weekOf = (c: BossClear) => bossPeriod('weekly', c.date)
    const [from, to] = props.ranges[scopeKey]
    const weeks: string[] = []
    for (let w = bossPeriod('weekly', from); w <= to; w = addDays(w, 7)) weeks.push(w)
    const chartDays = scopeKey === 'month'
      ? weeks.map(w => ({ date: w, label: `${formatDay(w)}~`, value: part.clears.filter(c => weekOf(c) === w).reduce((n, c) => n + clearMeso(c), 0) }))
      : grouped(part.clears, c => c.name, clearMeso).map(g => ({ date: g.name, label: g.name, value: g.amount }))
    return {
      title: '보스', tone: GOLD, value: plus(v.bossMeso), loss: false, op: '+', link: { to: '/ledger/bosses', label: '보스 수입 →' },
      terms: [{ label: '결정석', text: plus(v.bossMeso - v.bossLoot), c: GOLD }, { label: '물욕템 판매', text: plus(v.bossLoot), c: GOLD }, { label: '보스 수입', text: plus(v.bossMeso), c: GOLD }],
      boxes: [['잡은 보스', count(v.clears, '마리') + (v.monthlyClears ? ` (월간 ${v.monthlyClears})` : '')], ['1마리 평균', v.clears ? rounded(v.bossMeso / v.clears) : '-'], ['뜬 물욕템', count(loot.length, '개')], ['안 판 물욕템', count(loot.filter(l => l.price === null).length, '개')]],
      bars: [],
      chart: scopeKey === 'month' ? { title: '주별 보스 수입', unit: '주', days: chartDays } : { title: '캐릭터별 보스 수입', unit: '캐릭터', days: chartDays },
      log: {
        title: '보스 기록', total: count(v.clears, '마리'), empty: '잡은 보스가 없어요',
        // 주마다 캐릭터별 한 줄로 묶고(주 첫날 목요일 자리에), 뜬 물욕템은 메모 자리에 적는다
        rows: grouped(part.clears, c => `${weekOf(c)}|${c.name}`, clearMeso).map(g => ({
          date: weekOf(g.items[0]!), delta: g.amount, icon: null, mark: g.items[0]!.name.slice(0, 1), title: g.items[0]!.name,
          tag: count(g.items.length, '마리'),
          detail: g.items.map(c => bossLabel(c.bossId, c.difficulty)).join(', '),
          memo: g.items.flatMap(c => c.loot.map(l => l.item)).join(', '),
        })),
      },
    }
  }

  if (props.kind === 'item') {
    const net = v.itemEarned - v.itemSpent
    return {
      title: '장비', tone: LOSS, value: formatSigned(net), loss: net < 0, op: '−', link: { to: '/items', label: '장비 결산 →' },
      terms: [{ label: '판 메소', text: plus(v.itemEarned), c: GAIN }, { label: '쓴 메소', text: minus(v.itemSpent), c: LOSS }, { label: '장비 손익', text: formatSigned(net), c: net < 0 ? LOSS : GOLD }],
      boxes: [],
      bars: [cost('구매', LOSS, v.itemBought), cost('강화', GOLD, v.itemEnhanced), gain('판매', GAIN, v.itemEarned)],
      chart: { title: '날짜별 장비 손익', unit: '날', days: series(d => d.itemEarned - d.itemSpent) },
      log: {
        title: '장비 기록', total: count(part.itemLines.length, '건'), empty: '장비 결산에 적은 금액이 없어요',
        rows: part.itemLines.map(l => ({ date: l.date, delta: l.amount, icon: l.icon, mark: l.name.slice(0, 1), title: l.name, tag: ITEM_FLOW_LABELS[l.kind], detail: '', memo: '' })),
      },
    }
  }

  const income = dayIncome(v)
  const spent = v.itemSpent + v.entryOut
  const entryRows: Row[] = [
    ...part.entries.map((e) => {
      const delta = mesoEntryDelta(e)
      const what = e.item ? (e.count ? `${e.item} ${count(e.count, '개')}` : e.item) : ''
      return { date: e.date, delta, icon: e.icon, mark: delta < 0 ? '▼' : '▲', title: what || e.memo || mesoEntryLabel(e.type), tag: mesoEntryLabel(e.type), detail: '', memo: what ? e.memo ?? '' : '' }
    }),
    ...part.sales.map(s => ({ date: s.date, delta: dropSaleNet(s), icon: FRAGMENT_ICON, mark: '▲', title: `솔 에르다 조각 ${count(s.count, '개')}`, tag: '조각 판매', detail: '', memo: '' })),
  ]
  return {
    title: '순수익', tone: GOLD, value: formatSigned(dayNet(v)), loss: dayNet(v) < 0, op: '−', link: null,
    terms: [{ label: '번 돈', text: plus(income), c: GAIN }, { label: '쓴 돈', text: minus(spent), c: LOSS }, { label: '순수익', text: formatSigned(dayNet(v)), c: dayNet(v) < 0 ? LOSS : GOLD }],
    boxes: [],
    bars: [gain('사냥', GOLD, v.huntMeso), gain('보스', GOLD, v.bossMeso), gain('직접 등록 수입', GOLD, v.entryIn + v.saleMeso), gain('장비 판매', GAIN, v.itemEarned), cost('장비 구매·강화', LOSS, v.itemSpent), cost('직접 등록 지출', LOSS, v.entryOut)],
    chart: { title: '날짜별 순수익', unit: '날', days: series(dayNet) },
    log: { title: '직접 등록 내역', total: `들어온 ${plus(v.entryIn + v.saleMeso)} · 나간 ${minus(v.entryOut)}`, empty: '직접 등록한 기록이 없어요', rows: entryRows },
  }
}

const views = computed(() => ({ month: build('month'), week: build('week') }))
const view = computed(() => views.value[scope.value])
const periods = computed<{ key: Scope, label: string }[]>(() => [{ key: 'month', label: `${Number(props.month.slice(5))}월 전체` }, { key: 'week', label: props.weekLabel }])

const longest = computed(() => Math.max(1, ...view.value.bars.map(b => b.amount)))
// 날짜별 막대는 가장 큰 날을 꽉 찬 높이로 두고, 마이너스인 날은 빨갛게 그린다
const chart = computed(() => {
  const days = view.value.chart.days
  const peak = Math.max(1, ...days.map(d => Math.abs(d.value)))
  const recorded = days.filter(d => d.value)
  const best = recorded.reduce<{ date: string, value: number, label?: string } | null>((top, d) => (!top || d.value > top.value ? d : top), null)
  return {
    bars: days.map(d => ({ ...d, height: Math.abs(d.value) / peak * 100 })),
    labeled: days.some(d => d.label),
    best: best ? `가장 많은 ${view.value.chart.unit} ${best.label ?? formatDay(best.date)} ${formatSigned(best.value)}` : '기록이 없어요',
    average: recorded.length ? `${recorded.length}${view.value.chart.unit === '날' ? '일' : view.value.chart.unit === '주' ? '주' : '명'} 평균 ${formatSigned(floorMeso(recorded.reduce((n, d) => n + d.value, 0) / recorded.length))}` : '',
  }
})
// 기록을 날짜별로 묶어 최근 날부터, 날 안에서는 금액이 큰 순서로
const timeline = computed(() => [...Map.groupBy(view.value.log.rows, r => r.date)]
  .sort(([a], [b]) => b.localeCompare(a))
  .map(([date, rows]) => ({
    date,
    day: Number(date.slice(8)),
    weekday: WEEKDAYS[kstWeekday(date)],
    total: rows.reduce((n, r) => n + r.delta, 0),
    rows: [...rows].sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta)),
  })))
const sold = computed(() => fragmentSales(props.parts[scope.value].sales, props.parts[scope.value].entries))
const eaten = computed(() => props.parts[scope.value].hunts.reduce((n, h) => n + h.fragments, 0))
const usedFragments = computed(() => props.parts[scope.value].fragmentUses.reduce((n, u) => n + u.count, 0))
</script>

<template>
  <AppModal v-model="open" :title="`${formatMonth(month)} ${view.title} 정리`" :width="560">
    <div class="periods" role="tablist" aria-label="기간" :style="{ '--c': view.tone }">
      <button v-for="p in periods" :key="p.key" type="button" role="tab" :aria-selected="scope === p.key" @click="scope = p.key">
        <small>{{ p.label }}</small>
        <b :class="{ loss: views[p.key].loss }">{{ views[p.key].value }}</b>
      </button>
    </div>

    <div class="terms">
      <template v-for="(t, i) in view.terms" :key="i">
        <i v-if="i" class="op">{{ i === 1 ? view.op : '=' }}</i>
        <span class="term" :class="{ result: i === 2 }" :style="{ '--c': t.c }"><small>{{ t.label }}</small><b>{{ t.text }}</b></span>
      </template>
    </div>

    <div v-if="view.boxes.length" class="boxes">
      <span v-for="[label, text] in view.boxes" :key="label" class="box"><small>{{ label }}</small><b>{{ text }}</b></span>
    </div>

    <ul v-if="view.bars.length" class="bars">
      <li v-for="b in view.bars" :key="b.label" :style="{ '--c': b.c }">
        <span class="bar-label"><i />{{ b.label }}</span>
        <span class="track"><i :style="{ width: `${b.amount / longest * 100}%` }" /></span>
        <b>{{ b.text }}</b>
      </li>
    </ul>

    <div v-if="kind === 'hunt'" class="frag">
      <img :src="FRAGMENT_ICON" alt="">
      <span class="box"><small>먹은 조각</small><b>{{ count(eaten, '개') }}</b></span>
      <span class="box"><small>판 조각</small><b>{{ count(sold.count, '개') }}</b></span>
      <span class="box"><small>쓴 조각</small><b>{{ count(usedFragments, '개') }}</b></span>
      <span class="box"><small>안 판 조각</small><b>{{ count(fragments?.left ?? 0, '개') }}</b></span>
      <span class="box"><small>최근 개당</small><b>{{ fragments?.price ? rounded(fragments.price) : '-' }}</b></span>
    </div>

    <section class="panel">
      <header><h3>{{ view.chart.title }}</h3><small>{{ chart.best }}<template v-if="chart.average"> · {{ chart.average }}</template></small></header>
      <div class="chart" :style="{ '--c': kind === 'item' ? GAIN : view.tone }">
        <i v-for="d in chart.bars" :key="d.date" :class="{ loss: d.value < 0, none: !d.value }" :style="{ height: `${d.height}%` }" :title="`${d.label ?? formatDay(d.date)} ${formatSigned(d.value)}`" />
      </div>
      <div v-if="chart.labeled" class="axis labels"><span v-for="d in chart.bars" :key="d.date">{{ d.label }}</span></div>
      <div v-else class="axis"><span>{{ formatDay(ranges[scope][0]) }}</span><span>{{ formatDay(ranges[scope][1]) }}</span></div>
    </section>

    <section class="panel">
      <header><h3>{{ view.log.title }}</h3><small>{{ view.log.total }}</small></header>
      <ol class="timeline">
        <li v-for="day in timeline" :key="day.date" class="day">
          <div class="day-date" :title="kind === 'boss' ? `${formatDay(day.date)} 주` : formatDay(day.date)">
            <b v-if="kind === 'boss'" class="week">{{ formatDay(day.date) }}~</b>
            <b v-else>{{ day.day }}</b><small>{{ kind === 'boss' ? '주' : day.weekday }}</small>
            <span v-if="day.rows.length > 1" :class="toneOf(day.total)">{{ formatSigned(day.total, formatShortNumber) }}</span>
          </div>
          <ul>
            <li v-for="(r, i) in day.rows" :key="i" :data-tone="toneOf(r.delta)">
              <span class="mark"><img v-if="r.icon" :src="r.icon" alt=""><template v-else>{{ r.mark }}</template></span>
              <span class="row-main">
                <b>{{ r.title }}</b>
                <small><em class="tag">{{ r.tag }}</em><span v-if="r.detail">{{ r.detail }}</span><q v-if="r.memo">{{ r.memo }}</q></small>
              </span>
              <b class="row-amount">{{ formatSigned(r.delta) }}</b>
            </li>
          </ul>
        </li>
        <li v-if="!timeline.length" class="empty">{{ view.log.empty }}</li>
      </ol>
    </section>

    <div v-if="view.link" class="links">
      <NuxtLink :to="view.link.to" class="btn ghost compact">{{ view.link.label }}</NuxtLink>
    </div>
  </AppModal>
</template>

<style scoped>
.periods {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
.periods button {
  display: grid;
  gap: 2px;
  min-width: 0;
  padding: 8px 14px;
  background: var(--panel);
  border: 1px solid var(--panel-line);
  border-radius: 10px;
  color: var(--sub);
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: border-color var(--fast) ease, background var(--fast) ease;
}
.periods small {
  font-size: 13px;
}
.periods b {
  overflow: hidden;
  font-family: var(--f-title);
  font-size: 19px;
  font-weight: 400;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.periods button[aria-selected="true"] {
  background: var(--win);
  border-color: var(--gold);
  box-shadow: inset 0 0 0 1px var(--gold);
  color: var(--text);
}
.periods b.loss,
.periods button[aria-selected="true"] b.loss {
  color: var(--loss);
}

.terms {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr) auto minmax(0, 1.1fr);
  align-items: center;
  gap: 6px;
  margin-top: 10px;
}
.term {
  display: grid;
  gap: 1px;
  min-width: 0;
  padding: 8px 10px;
  background: var(--sunk);
  border: 1px solid var(--panel-line);
  border-radius: 10px;
}
.term.result {
  background: var(--win);
  border-color: var(--tip-line);
}
.term small {
  overflow: hidden;
  color: var(--sub);
  font-size: 12px;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.term b {
  overflow: hidden;
  color: var(--text);
  font-family: var(--f-title);
  font-size: 16px;
  font-weight: 400;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.op {
  color: var(--sub);
  font-family: var(--f-title);
  font-size: 18px;
  font-style: normal;
}

.boxes {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
  margin-top: 8px;
}
.box {
  display: grid;
  gap: 1px;
  min-width: 0;
}
.boxes .box {
  padding: 7px 10px;
  background: var(--panel);
  border: 1px solid var(--panel-line);
  border-radius: 8px;
}
.box small {
  color: var(--sub);
  font-size: 12px;
}
.box b {
  overflow: hidden;
  font-family: var(--f-title);
  font-size: 15px;
  font-weight: 400;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.bars {
  display: grid;
  gap: 6px;
  margin: 10px 0 0;
  padding: 10px 12px;
  background: var(--panel);
  border: 1px solid var(--panel-line);
  border-radius: 10px;
  list-style: none;
}
.bars li {
  display: grid;
  grid-template-columns: 116px minmax(0, 1fr) 104px;
  align-items: center;
  gap: 10px;
  font-size: 13px;
}
.bar-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--sub);
  white-space: nowrap;
}
.bar-label i {
  flex: none;
  width: 9px;
  height: 9px;
  background: var(--c);
  border-radius: 3px;
}
.track {
  height: 10px;
  overflow: hidden;
  background: var(--field);
  border-radius: 999px;
}
.track i {
  display: block;
  height: 100%;
  background: var(--c);
  border-radius: 999px;
  transition: width var(--fast) ease;
}
.bars b {
  font-family: var(--f-title);
  font-size: 14px;
  font-weight: 400;
  font-variant-numeric: tabular-nums;
  text-align: right;
  white-space: nowrap;
}

.frag {
  display: grid;
  grid-template-columns: 28px repeat(5, minmax(0, 1fr));
  align-items: center;
  gap: 10px;
  margin-top: 8px;
  padding: 8px 12px;
  background: var(--sunk);
  border: 1px solid var(--panel-line);
  border-radius: 10px;
}
.frag img {
  width: 28px;
  height: 28px;
  image-rendering: pixelated;
}

.panel {
  min-width: 0;
  margin-top: 8px;
  padding: 10px 12px;
  background: var(--panel);
  border: 1px solid var(--panel-line);
  border-radius: 10px;
}
.panel header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}
.panel h3 {
  flex: none;
  margin: 0;
  font-family: var(--f-title);
  font-size: 14px;
  font-weight: 400;
}
.panel header small {
  overflow: hidden;
  color: var(--sub);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.chart {
  display: flex;
  align-items: flex-end;
  gap: 2px;
  height: 56px;
  margin-top: 8px;
  border-bottom: 1px solid var(--panel-line);
}
.chart i {
  flex: 1;
  min-height: 2px;
  background: var(--c);
  border-radius: 3px 3px 0 0;
}
.chart i.loss {
  background: var(--loss);
}
.chart i.none {
  background: var(--field);
}
.axis {
  display: flex;
  justify-content: space-between;
  margin-top: 3px;
  color: var(--sub);
  font-size: 11px;
}
/* 막대마다 이름을 적을 땐 막대와 같은 너비로 나눈다 */
.axis.labels {
  gap: 2px;
}
.axis.labels span {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-align: center;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.day-date .week {
  font-size: 13px;
}

/* 기간을 바꿔도 창 높이가 그대로이게 타임라인은 정해진 높이 안에서 굴린다 */
.timeline {
  height: 204px;
  margin: 8px -6px 0 0;
  padding: 2px 6px 0 0;
  overflow-y: auto;
  list-style: none;
  scrollbar-width: thin;
  padding-right: max(10px, 6px);
}
/* 왼쪽에 날짜, 그 옆 세로 선과 점으로 날들을 이어 흐름을 보여 준다 */
.day {
  position: relative;
  display: grid;
  grid-template-columns: 48px minmax(0, 1fr);
  gap: 22px;
  padding-bottom: 10px;
}
.day::before {
  position: absolute;
  top: 8px;
  bottom: -8px;
  left: 58px;
  width: 2px;
  background: var(--panel-line);
  content: "";
}
.day:last-child::before {
  display: none;
}
.day::after {
  position: absolute;
  top: 8px;
  left: 54px;
  width: 10px;
  height: 10px;
  background: var(--panel);
  border: 2px solid var(--gold);
  border-radius: 50%;
  content: "";
}
.day-date {
  display: grid;
  grid-template-columns: auto auto;
  align-content: start;
  align-items: baseline;
  justify-content: end;
  gap: 0 3px;
  text-align: right;
}
.day-date b {
  font-family: var(--f-title);
  font-size: 20px;
  font-weight: 400;
  line-height: 26px;
  font-variant-numeric: tabular-nums;
}
.day-date small {
  color: var(--sub);
  font-size: 12px;
}
.day-date span {
  grid-column: 1 / -1;
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.day ul {
  display: grid;
  gap: 4px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.day ul li {
  --c: var(--tip-line);
  display: flex;
  align-items: center;
  gap: 9px;
  min-height: 40px;
  padding: 4px 10px 4px 8px;
  background: var(--bar);
  border-radius: 8px;
}
.day ul li[data-tone="gain"] {
  --c: var(--gain);
}
.day ul li[data-tone="loss"] {
  --c: var(--loss);
}
.mark {
  display: grid;
  flex: none;
  place-items: center;
  width: 28px;
  height: 28px;
  background: color-mix(in srgb, var(--c) 16%, transparent);
  border-radius: 8px;
  color: var(--c);
  font: 14px var(--f-title);
}
.mark img {
  width: 24px;
  height: 24px;
  object-fit: contain;
  image-rendering: pixelated;
}
.row-main {
  display: grid;
  flex: 1;
  gap: 2px;
  min-width: 0;
}
.row-main b {
  overflow: hidden;
  font-size: 14px;
  font-weight: 400;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.row-main small {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  color: var(--sub);
  font-size: 12px;
  white-space: nowrap;
}
.tag {
  flex: none;
  padding: 0 6px;
  background: color-mix(in srgb, var(--c) 14%, transparent);
  border-radius: 4px;
  color: var(--text);
  font-style: normal;
  line-height: 17px;
}
.row-main span {
  overflow: hidden;
  text-overflow: ellipsis;
}
/* 메모는 따옴표를 붙여 다른 덧말과 구분한다 */
.row-main q {
  flex: none;
  max-width: 60%;
  overflow: hidden;
  color: var(--text);
  text-overflow: ellipsis;
}
.row-amount {
  flex: none;
  color: var(--c);
  font-family: var(--f-title);
  font-size: 14px;
  font-weight: 400;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.gain {
  color: var(--gain);
}
.loss {
  color: var(--loss);
}
.timeline .empty {
  display: grid;
  place-items: center;
  height: 100%;
  border: 1px dashed var(--panel-line);
  border-radius: 8px;
  color: var(--sub);
  font-size: 13px;
}
.links {
  display: flex;
  justify-content: flex-end;
  margin-top: 10px;
}
@media (max-width: 520px) {
  .terms {
    grid-template-columns: 1fr;
  }
  .op {
    justify-self: center;
  }
  .boxes {
    grid-template-columns: 1fr 1fr;
  }
  .frag {
    grid-template-columns: 28px 1fr 1fr;
  }
  .frag img {
    grid-row: span 2;
  }
  .bars li {
    grid-template-columns: 96px minmax(0, 1fr) auto;
    gap: 6px;
  }
}
</style>
