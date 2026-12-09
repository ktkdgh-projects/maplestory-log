<script setup lang="ts">
import type { GrowthDay } from '#shared/calc/growth'

// 고른 날의 레벨·경험치·전투력. 예전 필드 말풍선에 있던 정보를 그대로 옮겼다
defineProps<{ day: GrowthDay | undefined, levelUpDate: string | null }>()
</script>

<template>
  <div class="card">
    <template v-if="day">
      <header>
        <b>{{ day.isToday ? '오늘' : formatMonthDay(day.date) }}</b>
        <span>{{ day.isToday ? '실시간' : '그날 새벽 기록' }}</span>
      </header>
      <div class="exp">
        <span class="label">Lv.{{ day.level }} 경험치</span>
        <b class="big">{{ day.expRate.toFixed(3) }}<small>%</small></b>
        <span class="gainline">
          <b v-if="day.gainPercent !== null" class="gain">{{ formatSignedPercent(day.gainPercent) }}</b>
          <template v-if="day.gainExp !== null"> · {{ formatSigned(day.gainExp) }}</template>
        </span>
        <span class="levelup" :class="{ off: !day.levelUp }">레벨업 Lv.{{ day.level - 1 }} → {{ day.level }}</span>
      </div>
      <dl>
        <div><dt>전투력</dt><dd>{{ day.combatPower === null ? '-' : formatKoreanNumber(day.combatPower) }}</dd></div>
        <div><dt>다음 레벨업</dt><dd>{{ levelUpDate ? formatDay(levelUpDate) : '-' }}</dd></div>
      </dl>
    </template>
  </div>
</template>

<style scoped>
.card {
  display: grid;
  align-content: start;
  gap: 14px;
}
header {
  display: flex;
  align-items: baseline;
  gap: 8px;
}
header b {
  font-family: var(--f-title);
  font-size: 15px;
}
header span {
  color: var(--sub);
  font-size: 12.5px;
}
.exp {
  display: grid;
  gap: 2px;
}
.label {
  color: var(--sub);
  font-size: 12.5px;
}
.big {
  font-family: var(--f-title);
  font-size: 34px;
  letter-spacing: -0.035em;
  line-height: 1.15;
}
.big small {
  margin-left: 2px;
  color: var(--sub);
  font-size: 18px;
}
.gainline {
  color: var(--sub);
  font-size: 12.5px;
}
.levelup {
  color: var(--gold);
  font-size: 12.5px;
  font-weight: 700;
}
/* 레벨업 줄은 없는 날에도 자리를 지켜 아래가 움직이지 않는다 */
.off {
  visibility: hidden;
}
dl {
  display: grid;
  margin: 0;
}
dl div {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 0;
  border-top: 1px solid var(--panel-line);
  font-size: 13.5px;
}
dt {
  color: var(--sub);
}
dd {
  margin: 0;
  font-weight: 700;
}
</style>
