<script setup lang="ts">
import type { LedgerSettings, MesoEntry, MesoHistoryKind, MesoHistoryRef, MesoHistoryResponse } from '#shared/types'
import { DEFAULT_AUCTION_FEE } from '#shared/data/auction'

const PERIODS = [
  { key: 'month', label: '이번 달' },
  { key: 'prev', label: '지난 달' },
  { key: '3m', label: '3개월' },
  { key: '1y', label: '1년' },
] as const
const KINDS: { key: Exclude<MesoHistoryKind, 'base'>, label: string, color: string, icon: string }[] = [
  { key: 'hunt', label: '사냥', color: 'var(--tip-line)', icon: 'M14.5 4H20v5.5L9.5 20 4 14.5 14.5 4ZM7 12l5 5M4 20l2.5-2.5' },
  { key: 'boss', label: '보스', color: 'var(--tip-line)', icon: 'M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5L3 8Z' },
  { key: 'item', label: '장비', color: 'var(--tip-line)', icon: 'M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6l8-3Z' },
  { key: 'entry', label: '직접 등록', color: 'var(--tip-line)', icon: 'M4 20h4L19 9l-4-4L4 16v4ZM13 7l4 4' },
]

const { me } = await useMe()
const today = kstToday()
const period = ref<typeof PERIODS[number]['key']>('month')
const range = computed(() => {
  const thisMonth = `${today.slice(0, 7)}-01`
  if (period.value === 'prev') {
    const from = `${shiftMonth(today.slice(0, 7), -1)}-01`
    return { from, to: addDays(thisMonth, -1) }
  }
  if (period.value === '3m') return { from: addDays(today, -89), to: today }
  if (period.value === '1y') return { from: addDays(today, -364), to: today }
  return { from: thisMonth, to: today }
})

const { getCachedData, revalidate } = useRevisitCache()
const [{ data, error, refresh, status }, { data: settings, refresh: refreshSettings }] = await Promise.all([
  // 다른 화면에서 고친 기록이 바로 보이게 내역은 들어올 때마다 새로 받는다
  useFetch<MesoHistoryResponse>('/api/ledger/history', { query: range, immediate: !!me.value, server: false }),
  useFetch<LedgerSettings>('/api/ledger/settings', { key: 'ledger-settings', immediate: !!me.value, getCachedData }),
])
revalidate(refreshSettings)
async function refreshAll() {
  await Promise.all([refresh(), refreshSettings()])
}

const shown = ref(new Set(KINDS.map(k => k.key)))
function toggleKind(key: Exclude<MesoHistoryKind, 'base'>) {
  const next = new Set(shown.value)
  if (next.has(key)) next.delete(key)
  else next.add(key)
  shown.value = next
}
const days = computed(() => (data.value?.days ?? [])
  .map(d => ({ ...d, rows: d.rows.filter(r => r.kind === 'base' || shown.value.has(r.kind)) }))
  .filter(d => d.rows.length))

const totals = computed(() => data.value?.totals ?? { income: 0, spent: 0, byKind: {} })
// 그래프 아래 종류별 막대: 들어온 것과 나간 것을 가장 큰 값에 맞춰 같은 눈금으로 그린다
const kindBars = computed(() => {
  const rows = KINDS.map(k => ({ ...k, income: totals.value.byKind[k.key]?.income ?? 0, spent: totals.value.byKind[k.key]?.spent ?? 0 })).filter(k => k.income || k.spent)
  const max = Math.max(1, ...rows.flatMap(k => [k.income, k.spent]))
  return rows.map(k => ({ ...k, incomeWidth: (k.income / max) * 100, spentWidth: (k.spent / max) * 100 }))
})
const kindLine = (sign: 'income' | 'spent') => KINDS
  .filter(k => totals.value.byKind[k.key]?.[sign])
  .map(k => `${k.label} ${formatShortNumber(totals.value.byKind[k.key]![sign])}`)
  .join(' · ')

const entryOpen = ref(false)
const editing = ref<MesoEntry | null>(null)
function edit(entry: MesoEntry) {
  editing.value = entry
  entryOpen.value = true
}

// 지우기 실패는 확인 모달 안에 뜬다
const DELETE_PATHS: Record<MesoHistoryRef['kind'], string> = { hunt: 'hunts', sale: 'sales', clear: 'clears', entry: 'entries' }
const { ask } = useConfirm()
async function askRemove(target: MesoHistoryRef, label: string, amount: number, date: string) {
  const ok = await ask({
    title: '기록 지우기',
    name: label,
    detail: formatDay(date),
    amount,
    note: '지우면 보유 메소와 일별 기록에서도 빠지고 되돌릴 수 없어요.',
    run: () => $fetch(`/api/ledger/${DELETE_PATHS[target.kind]}/${target.id}`, { method: 'DELETE' }),
  })
  if (ok) await refreshAll()
}

useHead({ title: '메소 내역 · 메이플스토리로그' })
</script>

<template>
  <KeyGate v-if="!me" v-bind="KEY_GATES.history" />

  <PageFrame v-else class="fit" title="메소 내역">
    <template #lead>
      <LedgerWallet :settings="settings ?? null" @changed="refreshAll" />
    </template>
    <template #actions>
      <LedgerSummaryButton kind="net" label="이달 순수익 정리" />
    </template>

    <p class="load-error" :class="{ show: error }" role="alert">{{ error ? errorMessage(error) : ' ' }}</p>

    <!-- 들어온 − 나간 = 순증감을 큰 숫자 한 줄 식으로. 지금 보유 메소는 제목 옆에 있다 -->
    <div class="eq">
      <div class="fig">
        <span class="label">들어온 메소</span>
        <b class="big gain">{{ data ? `+${formatKoreanNumber(totals.income)}` : '-' }}</b>
        <small class="ellipsis">{{ kindLine('income') || '기록 없음' }}</small>
      </div>
      <i class="op">−</i>
      <div class="fig">
        <span class="label">나간 메소</span>
        <b class="big loss">{{ data ? `-${formatKoreanNumber(totals.spent)}` : '-' }}</b>
        <small class="ellipsis">{{ kindLine('spent') || '기록 없음' }}</small>
      </div>
      <i class="op">=</i>
      <div class="fig">
        <span class="label">순증감 · {{ PERIODS.find(p => p.key === period)!.label }}</span>
        <b class="big" :class="{ loss: totals.income - totals.spent < 0 }">{{ data ? formatSigned(totals.income - totals.spent) : '-' }}</b>
        <small>{{ formatDay(range.from) }} ~ {{ range.from.slice(0, 4) === range.to.slice(0, 4) ? formatDay(range.to) : `${range.to.slice(0, 4)}년 ${formatMonthDay(range.to)}` }}</small>
      </div>
    </div>

    <div class="filters">
      <div class="seg" role="group" aria-label="기간">
        <button v-for="p in PERIODS" :key="p.key" type="button" :aria-pressed="period === p.key" @click="period = p.key">{{ p.label }}</button>
      </div>
      <!-- 종류는 여러 개를 켜고 끈다 -->
      <div class="seg kinds" role="group" aria-label="종류">
        <button v-for="k in KINDS" :key="k.key" type="button" :aria-pressed="shown.has(k.key)" @click="toggleKind(k.key)">{{ k.label }}</button>
      </div>
    </div>

    <div class="body">
      <LedgerHistoryList :days="days" :kinds="KINDS" :loading="status === 'pending' && !!data" :waiting="!data || status === 'pending'" @edit="edit" @remove="askRemove" />
      <LedgerBalanceChart :series="data?.series ?? []" :bars="kindBars" />
    </div>

    <LedgerEntryModal v-model="entryOpen" :entry="editing" :fee-rate="settings?.feeRate ?? DEFAULT_AUCTION_FEE" :balance="settings?.balance?.current ?? null" @saved="refreshAll" />
  </PageFrame>
</template>

<style scoped>
.load-error {
  height: 18px;
  margin: -14px 0 -4px;
  overflow: hidden;
  color: var(--loss);
  font-size: 13px;
  line-height: 18px;
  white-space: nowrap;
  text-overflow: ellipsis;
  opacity: 0;
}
.load-error.show {
  opacity: 1;
}
.eq {
  display: flex;
  align-items: flex-end;
  gap: 28px;
  margin-top: -14px;
}
.fig {
  display: grid;
  gap: 2px;
  min-width: 0;
}
.label {
  color: var(--sub);
  font-size: 12.5px;
}
.big {
  font-family: var(--f-title);
  font-size: 26px;
  letter-spacing: -0.03em;
  line-height: 1.2;
  white-space: nowrap;
}
.fig small {
  color: var(--sub);
  font-size: 12.5px;
}
.op {
  padding-bottom: 24px;
  color: var(--faint);
  font-size: 22px;
  font-style: normal;
  font-weight: 300;
}
.filters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.seg {
  display: flex;
  gap: 2px;
  padding: 3px;
  background: var(--sunk);
  border: 1px solid var(--panel-line);
  border-radius: 9px;
}
.seg button {
  padding: 4px 12px;
  background: none;
  border: 0;
  border-radius: 6px;
  color: var(--sub);
  font: 600 13px var(--f-body);
  white-space: nowrap;
  cursor: pointer;
  transition: color var(--fast) ease, background var(--fast) ease;
}
.seg button:hover {
  color: var(--text);
}
.seg button[aria-pressed="true"] {
  background: var(--win);
  box-shadow: 0 0 0 1px var(--panel-line);
  color: var(--text);
}
/* 끈 종류는 흐리게 */
.kinds button[aria-pressed="false"] {
  color: var(--faint);
  text-decoration: line-through;
  text-decoration-color: color-mix(in srgb, var(--faint) 60%, transparent);
}
.body {
  display: grid;
  flex: 1;
  grid-template-columns: minmax(0, 1fr) 320px;
  min-height: 0;
}
.body > :first-child {
  padding-right: 28px;
}
.body > :last-child {
  padding-left: 28px;
  border-left: 1px solid var(--panel-line);
}
@media (max-width: 1000px) {
  .body {
    grid-template-columns: 1fr;
    gap: 18px;
  }
  .body > :first-child {
    padding-right: 0;
  }
  .body > :last-child {
    padding: 18px 0 0;
    border-top: 1px solid var(--panel-line);
    border-left: 0;
  }
}
@media (max-width: 720px) {
  .eq {
    display: grid;
    gap: 10px;
  }
  .op {
    display: none;
  }
  .fig {
    grid-template-columns: auto minmax(0, 1fr);
    align-items: baseline;
    column-gap: 12px;
  }
  .fig .big {
    grid-row: 1;
    grid-column: 2;
    justify-self: end;
    font-size: 19px;
  }
  .fig small {
    grid-column: 1 / -1;
    font-size: 12px;
  }
}
@media (max-width: 520px) {
  .filters {
    display: grid;
    justify-content: stretch;
    gap: 6px;
  }
  .seg button {
    flex: 1;
    min-height: 32px;
    padding: 4px 6px;
  }
}
</style>
