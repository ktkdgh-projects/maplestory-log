<script setup lang="ts">
import type { BossBoardResponse, LedgerSettings } from '#shared/types'
import { bossPeriod } from '#shared/data/bosses'

const { me } = await useMe()
const route = useRoute()
const today = kstToday()
// 메소 내역에서 보스 줄을 눌러 오면 그 주를 연다
const week = ref(bossPeriod('weekly', queryDate(route.query, today) ?? today))

const { getCachedData, revalidate } = useRevisitCache()
const [{ data: board, error, refresh }, { data: settings, refresh: refreshSettings }] = await Promise.all([
  useFetch<BossBoardResponse>('/api/ledger/bosses', { query: { week }, immediate: !!me.value, getCachedData }),
  useFetch<LedgerSettings>('/api/ledger/settings', { key: 'ledger-settings', immediate: !!me.value, getCachedData }),
])
revalidate(refresh, refreshSettings)

async function refreshAll() {
  await Promise.all([refresh(), refreshSettings()])
}

useHead({ title: '보스 수입 · 메이플스토리로그' })
</script>

<template>
  <KeyGate v-if="!me" v-bind="KEY_GATES.bosses" />

  <PageFrame v-else class="fit" title="보스 수입">
    <template #lead>
      <LedgerWallet :settings="settings ?? null" @changed="refreshAll" />
    </template>
    <template #actions>
      <!-- 이달 정리와 주 넘기기를 한 묶음으로 -->
      <div class="period">
        <LedgerSummaryButton kind="boss" label="이달 보스 정리" />
        <span class="bar" aria-hidden="true" />
        <LedgerPager prev-label="지난주" next-label="다음주" :next-disabled="addDays(week, 7) > today" @prev="week = addDays(week, -7)" @next="week = addDays(week, 7)">
          {{ formatDay(week) }}(목) ~ {{ formatDay(addDays(week, 6)) }}(수)
        </LedgerPager>
      </div>
    </template>

    <LedgerBossBoard :settings="settings ?? null" :week="week" :editable="board?.editable ?? true" :roster="board?.roster ?? []" :clears="board?.clears ?? []" @changed="refreshAll">
      <p class="load-error" :class="{ show: error }" role="alert">{{ error ? errorMessage(error) : ' ' }}</p>
    </LedgerBossBoard>
  </PageFrame>
</template>

<style scoped>
.period {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 2px 0 10px;
  background: var(--win);
  border: 1px solid var(--panel-line);
  border-radius: 10px;
}
.period .bar {
  width: 1px;
  height: 16px;
  margin: 0 4px;
  background: var(--panel-line);
}
.load-error {
  height: 18px;
  margin: -8px 0 -10px;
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
</style>
