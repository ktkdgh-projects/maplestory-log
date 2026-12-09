<script setup lang="ts">
import { bossPeriod } from '#shared/data/bosses'

const props = defineProps<{
  week: string
  priceDate: string
  characters: number
  totals: { weeklyEarned: number, weeklyExpected: number, monthlyEarned: number, monthlyExpected: number, monthlyDone: boolean, loot: number, complete: boolean, completeCount: number }
}>()
const emit = defineEmits<{ clearAll: [] }>()

const sum = computed(() => props.totals.weeklyEarned + props.totals.monthlyEarned + props.totals.loot)
// 막대는 들어온 메소를 주간·월간·물욕으로 나눠 보여 준다. 아직 0이면 빈 막대
const parts = computed(() => [
  { key: 'weekly', value: props.totals.weeklyEarned },
  { key: 'monthly', value: props.totals.monthlyEarned },
  { key: 'loot', value: props.totals.loot },
].filter(p => p.value > 0))

// 이번 주를 볼 때만 다음 목요일 0시(KST) 초기화까지 남은 시간을 보여 준다. 화면에 붙은 뒤에만 재서 서버 렌더와 어긋나지 않게 한다
const now = ref<number | null>(null)
let clock: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  now.value = Date.now()
  clock = setInterval(() => (now.value = Date.now()), 60_000)
})
onBeforeUnmount(() => clearInterval(clock))
const resetLeft = computed(() => {
  if (now.value === null || props.week !== bossPeriod('weekly', kstToday())) return null
  const hours = (kstDayStart(addDays(props.week, 7)).getTime() - now.value) / 3_600_000
  return hours >= 24 ? `${Math.floor(hours / 24)}일 ${Math.floor(hours % 24)}시간` : `${Math.max(0, Math.floor(hours))}시간 ${Math.max(0, Math.floor((hours % 1) * 60))}분`
})
</script>

<template>
  <div class="sum">
    <div class="hero">
      <span class="label">이번 주 보스 수입</span>
      <b class="big">{{ formatKoreanNumber(sum) }}</b>
    </div>
    <div class="split">
      <div class="stack" :class="{ empty: !parts.length }">
        <i v-for="p in parts" :key="p.key" :class="p.key" :style="{ flexGrow: p.value }" />
      </div>
      <div class="legend">
        <span class="weekly">주간 결정석 <b>{{ formatKoreanNumber(totals.weeklyEarned) }}</b><small>/ 다 잡으면 {{ formatKoreanNumber(totals.weeklyExpected) }}</small></span>
        <span class="monthly">월간 결정석 <b>{{ formatKoreanNumber(totals.monthlyEarned) }}</b><small v-if="totals.monthlyDone && !totals.monthlyEarned">이번 달 다 잡음</small><small v-else>/ {{ formatKoreanNumber(totals.monthlyExpected) }}</small></span>
        <span class="loot" title="물욕템을 경매장에 팔고 받은 메소(수수료 뗀 값)">물욕 판매 <b>{{ formatKoreanNumber(totals.loot) }}</b></span>
      </div>
    </div>
    <div class="side">
      <span v-if="totals.complete || characters <= 1" class="state" :class="{ done: totals.complete }">{{ totals.complete ? '이번 주 전부 잡음' : characters ? `다 잡은 캐릭터 ${totals.completeCount}/${characters}` : '' }}</span>
      <button v-else type="button" class="btn compact" @click="emit('clearAll')">모든 캐릭터 전부 잡음</button>
      <small>
        <span :class="{ off: !resetLeft }">초기화까지 {{ resetLeft ?? '-' }} · </span>결정석 {{ formatDay(priceDate) }} 기준
      </small>
    </div>
  </div>
</template>

<style scoped>
.sum {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: end;
  gap: 12px 40px;
}
.hero {
  display: grid;
}
.label {
  color: var(--sub);
  font-size: 13px;
}
.big {
  font-family: var(--f-title);
  font-size: 34px;
  letter-spacing: -0.04em;
  line-height: 1.15;
  white-space: nowrap;
}
.split {
  display: grid;
  gap: 10px;
  min-width: 0;
  padding-bottom: 4px;
}
.stack {
  display: flex;
  gap: 3px;
  height: 10px;
}
.stack i {
  flex-basis: 0;
  min-width: 6px;
  border-radius: 3px;
  transition: flex-grow var(--normal) var(--ease-out);
}
.stack.empty {
  background: var(--sunk);
  border-radius: 3px;
}
.weekly { --c: var(--gold); }
.monthly { --c: color-mix(in srgb, var(--gold) 50%, var(--page)); }
.loot { --c: var(--tip-line); }
.stack i { background: var(--c); }
.legend {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 22px;
  color: var(--sub);
  font-size: 13px;
}
.legend span::before {
  content: "";
  display: inline-block;
  width: 8px;
  height: 8px;
  margin-right: 6px;
  border-radius: 2px;
  background: var(--c);
}
.legend b {
  margin-left: 4px;
  color: var(--text);
}
.legend small {
  margin-left: 4px;
  color: var(--faint);
  font-size: 12px;
}
.side {
  display: grid;
  justify-items: end;
  gap: 4px;
  padding-bottom: 2px;
  text-align: right;
}
.side small {
  color: var(--sub);
  font-size: 12px;
}
.state {
  color: var(--sub);
  font-size: 13px;
  font-weight: 700;
}
.state.done {
  color: var(--text);
}
.state.done::before {
  content: "";
  display: inline-block;
  width: 7px;
  height: 7px;
  margin-right: 6px;
  border-radius: 50%;
  background: var(--gold);
  vertical-align: 1px;
}
.off {
  display: none;
}
@media (max-width: 1000px) {
  .sum {
    grid-template-columns: 1fr;
    align-items: start;
  }
  .side {
    justify-items: start;
    text-align: left;
  }
}
</style>
