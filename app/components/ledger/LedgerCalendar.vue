<script setup lang="ts">
import { dayIncome, type LedgerDay } from '#shared/calc/ledger'

// weekStart: 위 주간 카드가 가리키는 주(목~수). 그 칸들에 옅은 띠를 깐다
const props = defineProps<{ month: string, days: Map<string, LedgerDay>, weekStart?: string }>()
const inWeek = (date: string) => !!props.weekStart && date >= props.weekStart && date <= addDays(props.weekStart, 6)
const selected = defineModel<string>({ required: true })

const LOOT_SHOWN = 3
const today = kstToday()
const cells = computed(() => calendarCells(props.month).map((date) => {
  const day = date ? props.days.get(date) : undefined
  // 그날 패널의 순수익과 맞게 장비 지출과 직접 등록 지출을 같이 센다
  return { date, day, income: day ? dayIncome(day) : 0, spent: day ? day.itemSpent + day.entryOut : 0 }
}))
</script>

<template>
  <div class="calendar">
    <div v-for="(w, i) in WEEKDAYS" :key="w" class="weekday" :class="{ sun: i === 0, sat: i === 6 }">{{ w }}</div>
    <template v-for="({ date, day, income, spent }, i) in cells" :key="date ?? `blank${i}`">
      <span v-if="!date" class="cell blank" />
      <button
        v-else
        type="button"
        class="cell"
        :class="{ on: date === selected, today: date === today, future: date > today, sun: i % 7 === 0, sat: i % 7 === 6, week: inWeek(date) }"
        :aria-pressed="date === selected"
        :aria-label="`${formatDay(date)} 선택`"
        :disabled="date > today"
        @click="selected = date"
      >
        <span class="in">
          <span class="top">
            <span class="num">{{ Number(date.slice(8)) }}</span>
            <small v-if="date === today" class="tag now">오늘</small>
            <small v-else-if="i % 7 === 4" class="tag">리셋</small>
            <small v-if="day?.fragments" class="frag" :title="`솔 에르다 조각 ${day.fragments}개`"><img src="/icons/sol-erda-fragment.png" alt="">{{ day.fragments }}</small>
          </span>
          <template v-if="day">
            <b v-if="income" class="income">+{{ formatShortNumber(income) }}</b>
            <span v-if="spent" class="sub">
              <b class="spent">-{{ formatShortNumber(spent) }}</b>
            </span>
            <span v-if="day.loot.length" class="loot">
              <LedgerLootIcon v-for="(item, k) in day.loot.slice(0, LOOT_SHOWN)" :key="k" :item="item" :size="18" />
              <small v-if="day.loot.length > LOOT_SHOWN">+{{ day.loot.length - LOOT_SHOWN }}</small>
            </span>
          </template>
        </span>
      </button>
    </template>
  </div>
</template>

<style scoped>
/* 칸 상자 없이 가는 선으로만 나눈 달력. 고른 날은 강조 테두리, 위 카드가 가리키는 주는 옅은 바탕 */
.calendar {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  grid-auto-rows: minmax(0, 1fr);
  grid-template-rows: auto;
  min-height: 0;
}
.weekday {
  padding: 0 0 6px 10px;
  color: var(--faint);
  font-size: 12px;
  font-weight: 600;
}
.weekday.sun,
.cell.sun .num {
  color: var(--loss);
}
/* 칸 높이에 따라 줄 배치를 바꾸려고 칸을 크기 기준(container)으로 둔다 */
.cell {
  position: relative;
  min-width: 0;
  min-height: 64px;
  padding: 0;
  overflow: hidden;
  container-type: size;
  background: none;
  border: 0;
  border-top: 1px solid var(--panel-line);
  border-left: 1px solid var(--panel-line);
  border-radius: 0;
  color: var(--text);
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: background var(--fast) ease;
}
.calendar > :nth-child(7n + 1) {
  border-left: 0;
}
.in {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 1px;
  height: 100%;
  padding: 7px 10px;
}
/* 낮은 칸은 번 금액과 쓴 금액을 한 줄에 두어 물욕템 줄이 바닥에 그대로 남게 한다 */
@container (max-height: 84px) and (min-width: 80px) {
  .in {
    display: grid;
    grid-template-rows: auto auto minmax(0, 1fr);
    grid-template-columns: auto minmax(0, 1fr);
    align-items: start;
    column-gap: 6px;
    row-gap: 0;
    padding: 4px 8px;
  }
  .top,
  .loot {
    grid-column: 1 / -1;
  }
  .top {
    min-height: 16px;
    line-height: 16px;
  }
  .income,
  .sub {
    line-height: 18px;
  }
  .sub {
    grid-column: 2;
  }
  .loot {
    align-self: end;
  }
}
/* 한 화면 고정일 때는 칸이 달력 줄 높이에 맞춰 줄어야 아래 줄을 덮지 않는다 */
@media (min-width: 1100px) and (min-height: 700px) {
  .cell {
    min-height: 0;
  }
}
.cell.blank {
  cursor: default;
}
.cell:not(.blank):not(:disabled):hover {
  background: color-mix(in srgb, var(--win) 80%, transparent);
}
.cell.future {
  cursor: default;
}
.cell.future .num {
  color: var(--faint);
}
.cell.week {
  background: color-mix(in srgb, var(--win) 70%, transparent);
}
.cell.on {
  border-radius: 6px;
  box-shadow: inset 0 0 0 2px var(--gold);
}
.num {
  color: var(--sub);
  font-size: 13px;
  font-weight: 600;
  line-height: 1.2;
}
.cell.on .num {
  color: var(--text);
}
.top {
  display: flex;
  align-items: center;
  gap: 5px;
  width: 100%;
  min-height: 18px;
}
.tag {
  color: var(--faint);
  font-size: 10.5px;
  font-weight: 600;
}
.tag.now {
  color: var(--gold);
  font-size: 11px;
}
.sub {
  display: flex;
  align-items: baseline;
  gap: 5px;
  max-width: 100%;
  overflow: hidden;
  white-space: nowrap;
}
.income {
  margin-top: 2px;
  color: var(--text);
  font-family: var(--f-title);
  font-size: 16px;
  letter-spacing: -0.02em;
  line-height: 1.25;
}
.spent {
  color: var(--loss);
  font-size: 12px;
  font-weight: 600;
  line-height: 1.2;
}
.frag {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 3px;
  margin-left: auto;
  color: var(--faint);
  font-size: 11.5px;
  font-weight: 500;
  line-height: 1;
}
.frag img {
  width: 12px;
  height: 12px;
  object-fit: contain;
  image-rendering: pixelated;
  opacity: 0.8;
}
.loot {
  display: flex;
  flex: none;
  align-items: center;
  gap: 2px;
  margin-top: auto;
}
.loot small {
  margin-left: 1px;
  color: var(--sub);
  font-size: 11px;
}
.income,
.spent {
  max-width: 100%;
  overflow: hidden;
  text-overflow: clip;
  white-space: nowrap;
}
/* 칸이 40px 남짓이라 금액은 작게, 조각·물욕템은 줄인다 */
@media (max-width: 520px) {
  .cell {
    min-height: 62px;
  }
  .in {
    padding: 4px 3px;
  }
  .num {
    font-size: 12px;
  }
  .tag,
  .frag {
    display: none;
  }
  .income,
  .spent {
    font-size: 10.5px;
    letter-spacing: -0.03em;
  }
  .loot > :nth-child(n + 2),
  .loot small {
    display: none;
  }
}
</style>
