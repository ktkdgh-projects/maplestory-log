<script setup lang="ts">
import type { GrowthDay } from '#shared/calc/growth'

const props = defineProps<{ days: GrowthDay[] }>()
const selected = defineModel<number>({ required: true })

// 경험치 절대값을 모두 알면 그것으로, 하나라도 모르면 퍼센트로 막대 높이를 정한다
const useExp = computed(() => props.days.slice(1).every(d => d.gainExp !== null))
const values = computed(() => props.days.map(d => Math.max((useExp.value ? d.gainExp : d.gainPercent) ?? 0, 0)))
const max = computed(() => Math.max(...values.value, 0))
const best = computed(() => (max.value > 0 ? values.value.indexOf(max.value) : -1))
const heightOf = (i: number) => `${max.value > 0 ? Math.max((values.value[i]! / max.value) * 100, 2) : 2}%`
// 막대 위 숫자: 그날 올린 퍼센트. 10% 넘으면 소수 첫째 자리까지만
const pctOf = (d: GrowthDay) => (d.gainPercent && d.gainPercent > 0 ? `${d.gainPercent >= 10 ? d.gainPercent.toFixed(1) : d.gainPercent.toFixed(2)}%` : '')
// 첫 칸과 달이 바뀌는 칸만 월을 붙인다
const labelOf = (d: GrowthDay, i: number) => {
  if (d.isToday) return '오늘'
  const day = Number(d.date.slice(8))
  return i === 0 || day === 1 ? `${Number(d.date.slice(5, 7))}/${day}` : String(day)
}
</script>

<template>
  <div class="bars-wrap">
    <div class="bars" :style="{ '--n': days.length }" role="group" aria-label="날마다 얻은 경험치">
      <button
        v-for="(d, i) in days"
        :key="d.date"
        type="button"
        class="day"
        :class="{ best: i === best, today: d.isToday, on: selected === i }"
        :style="{ '--h': heightOf(i), '--d': `${i * 20}ms` }"
        :aria-pressed="selected === i"
        :aria-label="`${formatMonthDay(d.date)} 경험치 ${d.gainPercent?.toFixed(2) ?? 0}%${d.levelUp ? ' · 레벨업' : ''}`"
        @click="selected = i"
      >
        <span class="col">
          <span class="tag">
            <b v-if="d.levelUp" class="up">UP</b>
            <small v-if="pctOf(d)" class="pct">{{ pctOf(d) }}</small>
          </span>
          <i />
        </span>
        <span class="lbl">{{ labelOf(d, i) }}</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.bars-wrap {
  min-height: 0;
  overflow-x: auto;
  scrollbar-width: thin;
}
.bars {
  display: grid;
  grid-template-columns: repeat(var(--n), minmax(14px, 1fr));
  gap: clamp(3px, 0.8vw, 8px);
  height: 100%;
  min-height: 150px;
  /* 가장 높은 막대 위 숫자·UP이 잘리지 않을 자리 */
  padding-top: 36px;
}
.day {
  display: grid;
  grid-template-rows: minmax(0, 1fr) auto;
  gap: 8px;
  min-width: 0;
  padding: 0;
  background: none;
  border: 0;
  color: var(--faint);
  font: inherit;
  cursor: pointer;
}
.col {
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  min-height: 0;
}
.col i {
  display: block;
  flex: none;
  height: var(--h);
  background: var(--tip-line);
  border-radius: 5px 5px 2px 2px;
  transform-origin: bottom;
  animation: rise 0.6s var(--ease-out) backwards;
  animation-delay: var(--d);
  transition: background var(--fast) ease, height 0.5s var(--ease-out);
}
@keyframes rise {
  from { transform: scaleY(0); }
}
.day:hover .col i {
  background: var(--sub);
}
.day.best .col i {
  background: color-mix(in srgb, var(--gold) 45%, var(--tip-line));
}
.day.on .col i {
  background: var(--gold);
}
/* 막대 바로 위에 퍼센트, 그 위에 레벨업 표시. 칸이 좁으면(30일 보기) 퍼센트는 숨긴다 */
.day {
  container-type: inline-size;
}
.tag {
  position: absolute;
  bottom: calc(var(--h) + 4px);
  left: 50%;
  display: grid;
  justify-items: center;
  gap: 2px;
  translate: -50% 0;
  pointer-events: none;
}
.pct {
  color: var(--sub);
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;
}
.day.on .pct,
.day.best .pct {
  color: var(--text);
}
@container (max-width: 40px) {
  .pct {
    display: none;
  }
}
.up {
  padding: 0 4px;
  background: color-mix(in srgb, var(--gold) 14%, transparent);
  border-radius: 4px;
  color: var(--gold);
  font-size: 10px;
  font-weight: 800;
  line-height: 15px;
}
.lbl {
  overflow: hidden;
  font-size: clamp(10px, 1.6vw, 11.5px);
  text-align: center;
  white-space: nowrap;
}
.day.today .lbl,
.day.on .lbl {
  color: var(--gold);
  font-weight: 700;
}
</style>
