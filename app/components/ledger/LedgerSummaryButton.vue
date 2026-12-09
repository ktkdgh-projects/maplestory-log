<script setup lang="ts">
import type { LedgerResponse } from '#shared/types'
import { bossPeriod } from '#shared/data/bosses'
import type { LedgerSummaryKind } from './LedgerSummaryModal.vue'

// 일별 기록 밖의 화면에서도 이번 달·이번 주 정리 창을 띄운다. 기록은 누를 때마다 새로 받는다
defineProps<{ kind: LedgerSummaryKind, label: string }>()

const today = kstToday()
const month = today.slice(0, 7)
const ranges = ledgerRanges(month, bossPeriod('weekly', today))
const data = ref<LedgerResponse | null>(null)
const open = ref(false)
const busy = ref(false)
const failed = ref(false)
const parts = computed(() => ({ month: ledgerBetween(data.value, ...ranges.month), week: ledgerBetween(data.value, ...ranges.week) }))

async function show() {
  busy.value = true
  failed.value = false
  try {
    data.value = await $fetch<LedgerResponse>('/api/ledger', { query: { month } })
    open.value = true
  }
  catch {
    failed.value = true
  }
  finally {
    busy.value = false
  }
}
</script>

<template>
  <button type="button" class="summary-btn" :class="{ failed }" :disabled="busy" :title="failed ? '불러오지 못했어요. 다시 눌러 주세요.' : undefined" @click="show">{{ label }} ›</button>
  <LedgerSummaryModal v-if="data" v-model="open" :kind="kind" :month="month" week-label="이번 주" :parts="parts" :ranges="ranges" :fragments="data.fragments" />
</template>

<style scoped>
.summary-btn {
  min-height: 32px;
  padding: 0 4px;
  background: none;
  border: 0;
  color: var(--sub);
  font: 14px var(--f-title);
  white-space: nowrap;
  cursor: pointer;
  transition: background var(--fast) ease;
}
.summary-btn:hover {
  color: var(--text);
}
.summary-btn.failed {
  color: var(--loss);
}
</style>
