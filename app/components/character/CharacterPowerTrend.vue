<script setup lang="ts">
const props = defineProps<{ powers: { date: string, value: number }[], name: string }>()

const W = 300
const H = 60
// 기록은 최신순으로 오므로 날짜순으로 뒤집는다
const points = computed(() => [...props.powers].reverse())
const line = computed(() => {
  const list = points.value
  if (list.length < 2) return ''
  const values = list.map(p => p.value)
  const max = Math.max(...values)
  const min = Math.min(...values)
  const span = max - min || 1
  return list.map((p, i) => `${i ? 'L' : 'M'}${((i / (list.length - 1)) * W).toFixed(1)} ${(H - 4 - ((p.value - min) / span) * (H - 10)).toFixed(1)}`).join(' ')
})
const first = computed(() => points.value[0])
const last = computed(() => points.value.at(-1))
// 두 배를 넘게 오르면 배수로, 아니면 퍼센트로 보여 준다
const change = computed(() => {
  if (!first.value || !last.value || !first.value.value) return ''
  const ratio = last.value.value / first.value.value
  return ratio >= 2 ? `×${ratio.toFixed(1)}` : formatSignedPercent((ratio - 1) * 100)
})
</script>

<template>
  <section v-if="line" class="trend">
    <header>
      <h3>{{ points.length }}일 전투력</h3>
      <NuxtLink :to="{ path: '/growth', query: { name } }" class="link">성장 기록 →</NuxtLink>
    </header>
    <svg :viewBox="`0 0 ${W} ${H}`" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="power-trend-fill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stop-color="var(--gold)" stop-opacity="0.25" />
          <stop offset="1" stop-color="var(--gold)" stop-opacity="0" />
        </linearGradient>
      </defs>
      <path :d="`${line} L${W} ${H} L0 ${H} Z`" fill="url(#power-trend-fill)" />
      <path :d="line" fill="none" stroke="var(--gold)" stroke-width="2" vector-effect="non-scaling-stroke" />
    </svg>
    <div class="ends">
      <span>{{ formatDay(first!.date) }} {{ formatKoreanNumber(first!.value) }}</span>
      <span>{{ formatDay(last!.date) }} <b>{{ formatKoreanNumber(last!.value) }}</b> <b class="up" :class="{ down: last!.value < first!.value }">{{ change }}</b></span>
    </div>
  </section>
</template>

<style scoped>
.trend {
  display: grid;
  gap: 8px;
}
header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
}
h3 {
  margin: 0;
  font-family: var(--f-title);
  font-size: 15px;
}
.link {
  color: var(--gold);
  font-size: 13px;
  font-weight: 600;
  text-decoration: none;
}
.link:hover {
  text-decoration: underline;
}
svg {
  display: block;
  width: 100%;
  height: 56px;
  overflow: visible;
}
.ends {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  color: var(--sub);
  font-size: 12px;
  white-space: nowrap;
}
.ends b {
  color: var(--text);
}
.ends b.up {
  color: var(--gain);
}
.ends b.down {
  color: var(--loss);
}
</style>
