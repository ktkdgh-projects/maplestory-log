<script setup lang="ts">
import type { LedgerResponse, LedgerSettings } from '#shared/types'
import type { LedgerSummaryKind } from '~/components/ledger/LedgerSummaryModal.vue'
import { dayNet, fragmentSales, summarizeLedger } from '#shared/calc/ledger'
import { DEFAULT_AUCTION_FEE } from '#shared/data/auction'
import { bossPeriod } from '#shared/data/bosses'

const { me } = await useMe()
const route = useRoute()
const today = kstToday()
// 메소 내역에서 날짜를 눌러 오면 그달·그날을 연다
const startDate = queryDate(route.query, today) ?? today
const month = ref(startDate.slice(0, 7))
const selectedDate = ref(startDate)

const { getCachedData, revalidate } = useRevisitCache()
const [{ data, error, refresh, status }, { data: settings, refresh: refreshSettings }] = await Promise.all([
  useFetch<LedgerResponse>('/api/ledger', { query: { month }, immediate: !!me.value, getCachedData }),
  useFetch<LedgerSettings>('/api/ledger/settings', { key: 'ledger-settings', immediate: !!me.value, getCachedData }),
])
revalidate(refresh, refreshSettings)

const weekStart = computed(() => bossPeriod('weekly', selectedDate.value))
// 정리 창과 위 카드가 같이 쓰는 그달·그 주의 범위와 기록
const ranges = computed(() => ledgerRanges(month.value, weekStart.value))
const parts = computed(() => ({ month: ledgerBetween(data.value, ...ranges.value.month), week: ledgerBetween(data.value, ...ranges.value.week) }))
const summarize = (part: ReturnType<typeof ledgerBetween>) => ({ ...summarizeLedger(part.hunts, part.clears, part.items, part.sales, part.entries), sold: fragmentSales(part.sales, part.entries) })
const summary = computed(() => summarize(parts.value.month))
const day = computed(() => ledgerBetween(data.value, selectedDate.value, selectedDate.value))

// 다른 달을 받는 동안만 흐리게 한다(다시 들어와 새로 받을 때는 그대로)
const switching = ref(false)
watch(month, (m) => {
  switching.value = true
  if (selectedDate.value.slice(0, 7) !== m) selectedDate.value = m === today.slice(0, 7) ? today : `${m}-01`
})
watch(status, (value) => {
  if (value !== 'pending') switching.value = false
})
const loading = computed(() => switching.value && status.value === 'pending')

// 위 카드는 고른 날이 든 주(목요일 초기화)만 간단히 보여 주고, 누르면 그 카드 종류만 정리한 창이 뜬다
const week = computed(() => summarize(parts.value.week))
const weekLabel = computed(() => (today >= weekStart.value && today <= addDays(weekStart.value, 6) ? '이번 주' : `${formatMonthDay(weekStart.value)}~${formatMonthDay(addDays(weekStart.value, 6))} 주`))
const summaryOpen = ref(false)
const summaryKind = ref<LedgerSummaryKind>('net')
function openSummary(kind: LedgerSummaryKind) {
  summaryKind.value = kind
  summaryOpen.value = true
}
const tiles = computed<{ kind: LedgerSummaryKind, label: string, note: string, value: string, gain: boolean, loss: boolean }[]>(() => {
  const w = week.value.total
  const item = w.itemEarned - w.itemSpent
  return [
    { kind: 'net', label: '순수익', note: '', value: formatSigned(dayNet(w)), gain: dayNet(w) > 0, loss: dayNet(w) < 0 },
    { kind: 'hunt', label: '사냥 메소', note: [w.minutes ? formatHuntTime(w.minutes) : '', w.fragments ? `조각 ${w.fragments.toLocaleString('ko-KR')}개` : ''].filter(Boolean).join(' · '), value: formatKoreanNumber(w.huntMeso + week.value.sold.meso), gain: false, loss: false },
    { kind: 'boss', label: '보스 수입', note: w.clears ? `${w.clears}마리` : '', value: formatKoreanNumber(w.bossMeso), gain: false, loss: false },
    { kind: 'item', label: '장비', note: '', value: formatSigned(item), gain: false, loss: item < 0 },
  ]
})

// 메소 판매·구매를 적으면 환전 목표도 같이 바뀌므로 함께 새로 받는다
async function refreshAll() {
  await Promise.all([refresh(), refreshSettings(), refreshNuxtData('cash-goal')])
}

useHead({ title: '일별 기록 · 메이플스토리로그' })
</script>

<template>
  <KeyGate v-if="!me" v-bind="KEY_GATES.days" />

  <PageFrame v-else class="fit" title="일별 기록">
    <template #lead>
      <LedgerWallet :settings="settings ?? null" @changed="refreshAll" />
    </template>
    <template #actions>
      <LedgerCashGoal />
      <LedgerPager prev-label="지난달" next-label="다음달" :next-disabled="month >= today.slice(0, 7)" @prev="month = shiftMonth(month, -1)" @next="month = shiftMonth(month, 1)">{{ formatMonth(month) }}</LedgerPager>
    </template>

    <p class="load-error" :class="{ show: error }" role="alert">{{ error ? errorMessage(error) : ' ' }}</p>

    <div class="summary" :class="{ loading }">
      <button v-for="t in tiles" :key="t.kind" type="button" class="tile" :aria-label="`${t.label} 정리 열기`" @click="openSummary(t.kind)">
        <span class="tile-label"><span class="ellipsis">{{ weekLabel }} {{ t.label }}</span><i class="ellipsis">{{ t.note || '›' }}</i></span>
        <span class="tile-value" :class="{ gain: t.gain, loss: t.loss }">{{ t.value }}</span>
      </button>
    </div>
    <div class="split" :class="{ loading }">
      <LedgerCalendar v-model="selectedDate" :month="month" :days="summary.days" :week-start="weekStart" />
      <div class="day-panel">
        <LedgerDayPanel
          :date="selectedDate"
          :hunts="day.hunts"
          :clears="day.clears"
          :items="day.items"
          :item-lines="day.itemLines"
          :sales="day.sales"
          :entries="day.entries"
          :fee-rate="settings?.feeRate ?? DEFAULT_AUCTION_FEE"
          :balance="settings?.balance?.current ?? null"
          :fragment-price="data?.fragments?.price ?? null"
          :fragment-uses="day.fragmentUses"
          :fragment-left="data?.fragments?.left ?? null"
          @changed="refreshAll"
        />
      </div>
    </div>

    <LedgerSummaryModal v-model="summaryOpen" :kind="summaryKind" :month="month" :week-label="weekLabel" :parts="parts" :ranges="ranges" :fragments="data?.fragments ?? null" />
  </PageFrame>
</template>

<style scoped>
.summary {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
  margin-top: -14px;
  transition: opacity var(--fast) ease;
}
.summary .tile {
  gap: 2px;
  padding: 11px 16px;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
/* 이름 줄이 길어져도 한 줄로 잘라 카드 높이가 늘지 않게 한다 */
.summary .tile-label {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
  font-size: 12.5px;
}
.tile-label i {
  min-width: 0;
  color: var(--faint);
  font-style: normal;
}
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
.loading {
  opacity: 0.55;
  pointer-events: none;
}
.split {
  display: grid;
  flex: 1;
  grid-template-columns: minmax(0, 1fr) minmax(340px, 380px);
  min-height: 0;
  transition: opacity var(--fast) ease;
}
.split > :first-child {
  padding-right: 28px;
}
.day-panel {
  min-height: 0;
  padding-left: 28px;
  border-left: 1px solid var(--panel-line);
}
@media (max-width: 1000px) {
  .summary {
    grid-template-columns: 1fr 1fr;
  }
  .split {
    grid-template-columns: 1fr;
    gap: 18px;
  }
  .split > :first-child {
    padding-right: 0;
  }
  .day-panel {
    padding: 18px 0 0;
    border-top: 1px solid var(--panel-line);
    border-left: 0;
  }
}
@media (max-width: 520px) {
  .summary {
    gap: 6px;
  }
  .summary .tile {
    padding: 9px 12px;
  }
  .summary .tile-value {
    font-size: 18px;
  }
}
</style>
