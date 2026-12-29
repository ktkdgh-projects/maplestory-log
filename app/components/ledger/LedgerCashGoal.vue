<script setup lang="ts">
import type { CashGoal, CashGoalEntry, CashGoalResponse } from '#shared/types'
import { cashDelta, cashGoalCounts, cashGoalProgress, cashMonthKey } from '#shared/calc/cashGoal'
import { bossPeriod } from '#shared/data/bosses'

// 환전 목표: 기간 안에 메소를 팔아 모을 현금. 직접 등록한 메소 판매·구매가 그대로 진행에 반영된다
const { data, refresh } = useLazyFetch<CashGoalResponse>('/api/ledger/cash-goal', { key: 'cash-goal', server: false })

const today = kstToday()
const goal = computed(() => data.value?.goal ?? null)
const entries = computed(() => data.value?.entries ?? [])
const progress = computed(() => (goal.value ? cashGoalProgress(goal.value, entries.value, today) : null))

const won = (n: number) => `${formatKoreanNumber(n)}원`
// 제목 줄 버튼은 만 원까지만 짧게
const man = (n: number) => (Math.abs(n) < 5000 ? '0' : `${Math.round(n / 1e4).toLocaleString('ko-KR')}만`)
const percentOf = (ratio: number) => `${(ratio * 100).toFixed(ratio < 0.1 ? 1 : 0)}%`
// 크게 보여 줄 것은 지금 채울 달(시작 전이면 첫 달). 기간이 끝났으면 전체를 보여 준다
const focus = computed(() => {
  const p = progress.value
  if (!p || !goal.value) return null
  return p.current
    ? { title: `${p.current.month}월 목표 · ${p.current.weeks}주`, saved: p.current.saved, of: p.current.quota, ratio: p.current.ratio, left: p.current.left }
    : { title: '전체 목표', saved: p.saved, of: goal.value.target, ratio: p.ratio, left: p.left }
})
// 달 칸: 해마다 한 줄, 1~12월 자리에 놓는다(기간에 없는 달은 빈자리)
const years = computed(() => [...Map.groupBy(progress.value?.months ?? [], m => m.year)].map(([year, list]) => ({
  year,
  cells: Array.from({ length: 12 }, (_, i) => list.find(m => m.month === i + 1) ?? null),
})))
// 1억 메소를 현금 얼마에 바꿨는지
const rateOf = (e: { amount: number, cash: number }) => (e.amount ? Math.round(e.cash / (e.amount / 1e8)).toLocaleString('ko-KR') : '-')

const open = ref(false)
const editing = ref(false)
// 기간은 주 단위(목~수): 시작은 그 주 목요일, 끝은 그 주 수요일로 맞춘다
const weekStart = (date: string) => bossPeriod('weekly', date)
const weekEnd = (date: string) => addDays(weekStart(date), 6)
// 달력에서 고른 주 7일을 한 덩어리로 칠하고, 칸 아래에 그 주를 적어 준다
const weekDays = (date: string) => Array.from({ length: 7 }, (_, i) => addDays(weekStart(date), i))
const weekText = (date: string) => `${formatDay(weekStart(date))} ~ ${formatDay(weekEnd(date))}`
const YEARS = [1, 2, 3]
const yearsLater = (date: string, years: number) => weekEnd(`${Number(date.slice(0, 4)) + years}${date.slice(4)}`)
const form = reactive({ target: null as number | null, from: weekStart(today), to: yearsLater(today, 3) })
const busy = ref(false)
const failure = ref('')

const fromPick = computed({
  get: () => form.from,
  set: (date: string) => {
    form.from = weekStart(date)
    if (form.to <= form.from) form.to = weekEnd(form.from)
  },
})
const toPick = computed({ get: () => form.to, set: (date: string) => (form.to = weekEnd(date)) })
const formWeeks = computed(() => Math.round((Date.parse(form.to) - Date.parse(form.from)) / 86_400_000 + 1) / 7)
function startEdit() {
  const g = goal.value
  form.target = g?.target ?? null
  form.from = weekStart(g?.from ?? today)
  form.to = g ? weekEnd(g.to) : yearsLater(form.from, 3)
  failure.value = ''
  editing.value = true
}
function show() {
  editing.value = false
  picked.value = null
  open.value = true
}
const targetText = computed({
  get: () => mesoToManText(form.target),
  set: (input: string) => {
    form.target = manTextToMeso(input)
    failure.value = ''
  },
})

const putGoal = (value: CashGoal | null) => $fetch('/api/ledger/cash-goal', { method: 'PUT', body: { goal: value } })
async function save() {
  if (!form.target) {
    failure.value = '목표 금액을 적어 주세요.'
    return
  }
  busy.value = true
  failure.value = ''
  try {
    await putGoal({ target: form.target, from: form.from, to: form.to, include: goal.value?.include })
    await refresh()
    editing.value = false
  }
  catch (error) {
    failure.value = errorMessage(error)
  }
  finally {
    busy.value = false
  }
}
// 시작 전에 판 기록을 목표에 넣거나 뺀다
const counts = (e: CashGoalEntry) => !goal.value || cashGoalCounts(goal.value, e)
const countedSize = computed(() => entries.value.filter(counts).length)
// 환전 기록을 달마다 묶는다. 목표 기간의 지난 달은 기록이 없어도 한 줄을 둔다
const groups = computed(() => {
  const plan = new Map((progress.value?.months ?? []).filter(m => m.state !== 'future').map(m => [m.key, m]))
  const keys = [...new Set([...plan.keys(), ...entries.value.map(e => cashMonthKey(e.date))])].sort().reverse()
  return keys.map((key) => {
    const list = entries.value.filter(e => cashMonthKey(e.date) === key)
    const month = plan.get(key) ?? null
    return { key, label: `${key.slice(0, 4)}.${Number(key.slice(5))}`, month, list, sum: list.filter(counts).reduce((n, e) => n + cashDelta(e), 0) }
  })
})
// 위 달 칸을 누르면 아래 목록이 그 달 기록만 보여 준다. 다시 누르면 전체
const picked = ref<string | null>(null)
const shownGroups = computed(() => (picked.value ? groups.value.filter(g => g.key === picked.value) : groups.value))
async function toggleInclude(e: CashGoalEntry) {
  const g = goal.value
  if (!g || busy.value) return
  busy.value = true
  try {
    const include = g.include?.includes(e.id) ? g.include.filter(id => id !== e.id) : [...(g.include ?? []), e.id]
    await putGoal({ ...g, include })
    await refresh()
  }
  finally {
    busy.value = false
  }
}
const { ask } = useConfirm()
async function clearGoal() {
  const g = goal.value
  if (!g) return
  const ok = await ask({
    title: '환전 목표 없애기',
    name: `${won(g.target)} · ${formatDay(g.from)} ~ ${g.to.replaceAll('-', '.')}`,
    note: '목표만 없어지고, 적어 둔 메소 판매·구매 기록은 그대로 남아요.',
    action: '없애기',
    run: () => putGoal(null),
  })
  if (!ok) return
  await refresh()
  open.value = false
}
</script>

<template>
  <button type="button" class="chip" :class="{ none: !focus, off: !data }" :title="focus ? `${focus.title} ${won(focus.of)} 중 ${won(focus.saved)}` : '환전 목표'" @click="show">
    <svg class="chip-icon" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.25" /><circle cx="8" cy="8" r="3.25" /><circle class="dot" cx="8" cy="8" r="1" /></svg>
    <span class="chip-label">목표</span>
    <template v-if="focus">
      <b>{{ man(focus.saved) }}</b>
      <span class="chip-of">/ {{ man(focus.of) }}</span>
      <span class="chip-bar"><i :style="{ width: `${focus.ratio * 100}%` }" /></span>
    </template>
  </button>

  <AppModal v-model="open" :title="editing ? (goal ? '환전 목표 고치기' : '환전 목표 정하기') : '환전 목표'" :width="520">
    <!-- 목표 정하기·고치기 -->
    <form v-if="editing" class="form" novalidate @submit.prevent="save">
      <label for="cash-goal-target" class="field">
        <span class="label">목표 금액</span>
        <span class="box">
          <input id="cash-goal-target" v-model="targetText" class="field-input" inputmode="numeric" autocomplete="off" placeholder="0">
          <small class="unit">만 원</small>
        </span>
        <small class="hint">{{ form.target ? won(form.target) : ' ' }}</small>
      </label>
      <div class="two">
        <div class="field">
          <span class="label">시작하는 주</span>
          <DatePicker v-model="fromPick" :accents="weekDays(form.from)" field />
          <small class="week">{{ weekText(form.from) }} 주부터</small>
        </div>
        <div class="field">
          <span class="label">끝나는 주</span>
          <DatePicker v-model="toPick" :min="addDays(form.from, 7)" :accents="weekDays(form.to)" field />
          <small class="week">{{ weekText(form.to) }} 주까지</small>
        </div>
      </div>
      <p class="until">
        <span>목~수 {{ formWeeks }}주 · 주마다 {{ form.target ? won(Math.round(form.target / formWeeks)) : '-' }}</span>
        <span class="quick">
          <button v-for="y in YEARS" :key="y" type="button" :class="{ on: form.to === yearsLater(form.from, y) }" @click="form.to = yearsLater(form.from, y)">{{ y }}년</button>
        </span>
      </p>
      <!-- 늘 자리를 잡아 두어 오류가 떠도 버튼이 밀리지 않는다 -->
      <p class="fail" :class="{ show: failure }" role="alert">{{ failure || ' ' }}</p>
      <div class="foot">
        <button v-if="goal" type="button" class="text-btn danger" @click="clearGoal">목표 없애기</button>
        <span class="gap" />
        <button type="button" class="btn ghost compact" @click="editing = false">취소</button>
        <button class="btn compact" :disabled="busy">저장</button>
      </div>
    </form>

    <!-- 진행 -->
    <template v-else>
      <template v-if="goal && progress && focus">
        <div class="hero">
          <span class="label">{{ focus.title }}<template v-if="progress.current"> · {{ formatDay(progress.current.last) }}까지</template><template v-else> · {{ goal.to.replaceAll('-', '.') }}까지</template></span>
          <p class="big"><b>{{ won(focus.saved) }}</b><span>/ {{ won(focus.of) }}</span><em>{{ percentOf(focus.ratio) }}</em></p>
          <div class="bar"><i :style="{ width: `${focus.ratio * 100}%` }" /></div>
          <p class="under">
            <span>{{ focus.left ? `남은 돈 ${won(focus.left)}` : '다 채웠어요' }}</span>
            <span v-if="progress.current"><template v-if="progress.current.state === 'now'">이번 주 {{ won(progress.week) }} · </template>주마다 {{ won(progress.weekNeed) }}</span>
          </p>
        </div>

        <!-- 달마다 한 칸: 채운 만큼 차오르고, 다 채운 달은 진하게 -->
        <section class="years" aria-label="달마다 채운 정도">
          <div class="year head"><span /><small v-for="n in 12" :key="n">{{ n }}</small></div>
          <div v-for="y in years" :key="y.year" class="year">
            <span>{{ y.year }}</span>
            <template v-for="(m, i) in y.cells" :key="i">
              <button v-if="m" type="button" class="cell" :class="[m.state, { hit: m.hit && m.state !== 'future', on: picked === m.key }]" :disabled="m.state === 'future'" :aria-pressed="picked === m.key" :aria-label="`${m.year}년 ${m.month}월 기록 보기`" :title="`${m.year}.${m.month} · ${won(m.quota)} 중 ${won(m.saved)}`" @click="picked = picked === m.key ? null : m.key"><u :style="{ height: `${m.state === 'future' ? 0 : m.ratio * 100}%` }" /></button>
              <i v-else class="cell void" />
            </template>
          </div>
        </section>

        <!-- 이번 달이 없으면 맨 위가 이미 전체라 같은 줄을 또 두지 않는다 -->
        <p v-if="progress.current" class="whole">
          <span>전체 <b>{{ won(progress.saved) }}</b> / {{ won(goal.target) }} · {{ percentOf(progress.ratio) }}</span>
          <span>{{ goal.to.replaceAll('-', '.') }}까지</span>
        </p>
      </template>
      <p v-else class="unset">아직 정한 목표가 없어요</p>

      <section class="log">
        <h3>
          {{ picked ? `${shownGroups[0]?.label ?? ''} 환전` : '달마다 환전' }} <small v-if="!picked">{{ countedSize }}건</small>
          <button v-if="picked" type="button" class="all" @click="picked = null">전체 보기</button>
        </h3>
        <div v-if="groups.length" class="groups">
          <div v-for="g in shownGroups" :key="g.key" class="group">
            <header :class="{ now: g.month?.state === 'now' }">
              <b class="ym">{{ g.label }}</b>
              <span class="mbar"><i v-if="g.month?.quota" :style="{ width: `${g.month.ratio * 100}%` }" /></span>
              <b class="sum">{{ won(g.sum) }}</b>
              <small>{{ g.month?.quota ? `/ ${won(g.month.quota)} · ${percentOf(g.month.ratio)}` : '' }}</small>
            </header>
            <p v-if="picked && !g.list.length" class="empty">이 달엔 환전한 기록이 없어요</p>
            <ol v-if="g.list.length">
              <li v-for="e in g.list" :key="e.id" :class="{ out: !counts(e) }">
                <span class="date">{{ formatDay(e.date) }}</span>
                <span class="what">{{ e.type === 'meso-sell' ? '메소 판매' : '메소 구매' }} {{ formatKoreanNumber(e.amount) }} <small>1억당 {{ rateOf(e) }}원</small></span>
                <b class="cash" :class="cashDelta(e) < 0 ? 'loss' : 'gain'">{{ formatSigned(cashDelta(e)) }}원</b>
                <button v-if="goal && e.date < goal.from" type="button" class="pick" :aria-label="`${formatDay(e.date)} 기록 ${counts(e) ? '목표에서 빼기' : '목표에 넣기'}`" @click="toggleInclude(e)">{{ counts(e) ? '빼기' : '넣기' }}</button>
                <span v-else />
              </li>
            </ol>
          </div>
        </div>
        <p v-else class="empty">직접 등록에서 메소 판매를 적으면 여기에 쌓여요</p>
      </section>

      <div class="foot">
        <span class="gap" />
        <button type="button" class="btn ghost compact" @click="startEdit">{{ goal ? '수정' : '목표 정하기' }}</button>
      </div>
    </template>
  </AppModal>
</template>

<style scoped>
/* 제목 줄에 놓이는 작은 진행 표시. 누르면 자세히 */
.chip {
  position: relative;
  display: inline-flex;
  align-items: baseline;
  gap: 6px;
  height: 32px;
  padding: 0 10px 4px;
  background: none;
  border: 1px solid transparent;
  border-radius: 8px;
  color: var(--text);
  font: inherit;
  line-height: 28px;
  white-space: nowrap;
  cursor: pointer;
  transition: background var(--fast) ease, border-color var(--fast) ease;
}
.chip:hover {
  background: var(--win);
  border-color: var(--panel-line);
}
.chip-icon {
  align-self: center;
  width: 15px;
  height: 15px;
  fill: none;
  stroke: var(--gold);
  stroke-width: 1.5;
}
.chip-icon .dot {
  fill: var(--gold);
  stroke: none;
}
.unset {
  margin: 2px 0 0;
  color: var(--sub);
  font-size: 13px;
}
.chip-label,
.chip-of {
  color: var(--sub);
  font-size: 13px;
}
.chip b {
  font-family: var(--f-title);
  font-size: 16px;
}
.chip-bar {
  position: absolute;
  right: 10px;
  bottom: 3px;
  left: 10px;
  height: 3px;
  overflow: hidden;
  background: var(--panel-line);
  border-radius: 2px;
}
.chip-bar i,
.bar i {
  display: block;
  height: 100%;
  background: var(--gold);
  border-radius: inherit;
  transition: width var(--normal) var(--ease-out);
}
.chip.none {
  padding-bottom: 0;
  color: var(--sub);
  font-size: 13px;
  font-weight: 600;
  line-height: 30px;
}
.chip.none:hover {
  color: var(--text);
}
.off {
  visibility: hidden;
}
.label {
  color: var(--sub);
  font-size: 12.5px;
}
.hero {
  display: grid;
  gap: 6px;
}
.big {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin: 0;
}
.big b {
  font-family: var(--f-title);
  font-size: 32px;
  letter-spacing: -0.04em;
  line-height: 1.1;
}
.big span {
  color: var(--sub);
  font-size: 15px;
}
.big em {
  margin-left: auto;
  color: var(--gold);
  font-family: var(--f-title);
  font-size: 18px;
  font-style: normal;
}
.bar {
  height: 8px;
  overflow: hidden;
  background: var(--sunk);
  border-radius: 4px;
}
.under,
.whole {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  margin: 0;
  color: var(--sub);
  font-size: 13px;
}
.whole b {
  color: var(--text);
}
.years {
  display: grid;
  gap: 4px;
  padding: 12px 0;
  border-top: 1px solid var(--panel-line);
  border-bottom: 1px solid var(--panel-line);
}
.year {
  display: grid;
  grid-template-columns: 40px repeat(12, minmax(0, 1fr));
  align-items: center;
  gap: 4px;
  color: var(--sub);
  font-size: 12px;
}
.year.head small {
  color: var(--faint);
  font-size: 11px;
  text-align: center;
}
.cell {
  position: relative;
  height: 22px;
  padding: 0;
  cursor: pointer;
  overflow: hidden;
  background: var(--sunk);
  border: 1px solid var(--panel-line);
  border-radius: 5px;
}
.cell u {
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  background: color-mix(in srgb, var(--gold) 45%, transparent);
}
.cell.hit u {
  background: var(--gold);
}
.cell.now {
  border-color: var(--gold);
}
.cell:not(:disabled):hover,
.cell.on {
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--text) 70%, transparent);
}
.cell.future {
  cursor: default;
  background: none;
}
.cell.void {
  visibility: hidden;
}
.log {
  display: grid;
  gap: 8px;
}
.log h3 {
  margin: 0;
  font-family: var(--f-title);
  font-size: 15px;
}
.log h3 {
  display: flex;
  align-items: baseline;
  min-height: 24px;
}
.all {
  margin-left: auto;
  padding: 0;
  background: none;
  border: 0;
  color: var(--sub);
  font: 600 12.5px var(--f-body);
  cursor: pointer;
}
.all:hover {
  color: var(--text);
}
.log h3 small {
  margin-left: 6px;
  color: var(--faint);
  font-family: var(--f-body);
  font-size: 12px;
  font-weight: 500;
}
.groups {
  display: grid;
  gap: 10px;
  align-content: start;
  height: 264px;
  padding-right: 10px;
  overflow-y: auto;
}
/* 달 한 줄: 달 · 막대 · 그 달 환전한 돈 · 채울 돈 */
.group header {
  display: grid;
  grid-template-columns: 56px minmax(0, 1fr) auto 132px;
  align-items: center;
  gap: 10px;
  min-height: 34px;
  padding: 0 10px;
  background: var(--sunk);
  border: 1px solid transparent;
  border-radius: 8px;
}
.group header.now {
  border-color: color-mix(in srgb, var(--gold) 45%, transparent);
}
.ym {
  font-size: 13px;
}
.mbar {
  height: 5px;
  overflow: hidden;
  background: var(--panel-line);
  border-radius: 3px;
}
.mbar i {
  display: block;
  height: 100%;
  background: var(--gold);
  border-radius: inherit;
}
.sum {
  font-family: var(--f-title);
  font-size: 15px;
  white-space: nowrap;
}
.group header small {
  overflow: hidden;
  color: var(--sub);
  font-size: 12px;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.group ol {
  display: grid;
  margin: 0;
  padding: 0 10px;
  list-style: none;
}
.group li {
  display: grid;
  grid-template-columns: 46px minmax(0, 1fr) auto 44px;
  align-items: center;
  gap: 10px;
  min-height: 32px;
  font-size: 13px;
}
.date {
  color: var(--sub);
}
.what {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.what small {
  margin-left: 4px;
  color: var(--sub);
  font-size: 12px;
}
.cash {
  font-family: var(--f-title);
  font-size: 14px;
  white-space: nowrap;
}
/* 시작 전에 팔아 목표에 안 넣은 기록 */
.group li.out .date,
.group li.out .what,
.group li.out .cash {
  opacity: 0.45;
}
.pick {
  height: 24px;
  padding: 0;
  background: none;
  border: 1px solid var(--panel-line);
  border-radius: 6px;
  color: var(--sub);
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.pick:hover {
  border-color: var(--gold);
  color: var(--text);
}
.empty {
  margin: 0;
  padding: 10px 0;
  color: var(--faint);
  font-size: 13px;
}
.foot {
  display: flex;
  align-items: center;
  gap: 8px;
}
.gap {
  flex: 1;
}
.text-btn {
  padding: 4px 2px;
  background: none;
  border: 0;
  color: var(--sub);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}
.text-btn:hover {
  color: var(--text);
}
.text-btn.danger:hover {
  color: var(--loss);
}
.form {
  display: grid;
  gap: 14px;
}
.field {
  display: grid;
  gap: 6px;
  min-width: 0;
}
.field .label {
  font-size: 13px;
  font-weight: 600;
}
.box {
  position: relative;
  display: block;
}
.box .field-input {
  min-height: 44px;
  padding-right: 52px;
  font-family: var(--f-title);
  font-size: 18px;
  text-align: right;
}
.unit {
  position: absolute;
  top: 50%;
  right: 12px;
  translate: 0 -50%;
  color: var(--faint);
  font-size: 13px;
  pointer-events: none;
}
.hint {
  height: 16px;
  color: var(--gold);
  font-size: 12.5px;
  line-height: 16px;
  text-align: right;
}
.two {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.week {
  color: var(--sub);
  font-size: 12.5px;
}
.until {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin: 0;
  color: var(--sub);
  font-size: 13px;
}
.quick {
  display: flex;
  gap: 4px;
}
.quick button {
  height: 26px;
  padding: 0 10px;
  background: none;
  border: 1px solid var(--panel-line);
  border-radius: 6px;
  color: var(--sub);
  font: inherit;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
}
.quick button.on {
  border-color: var(--gold);
  color: var(--text);
}
.fail {
  height: 18px;
  margin: -8px 0 -8px;
  overflow: hidden;
  color: var(--loss);
  font-size: 12.5px;
  line-height: 18px;
  white-space: nowrap;
  text-overflow: ellipsis;
  opacity: 0;
}
.fail.show {
  opacity: 1;
}
@media (max-width: 520px) {
  .chip-of {
    display: none;
  }
  .two {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
