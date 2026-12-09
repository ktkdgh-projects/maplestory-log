<script setup lang="ts">
interface Total { label: string, value: string, tone: string }
// 지금 레벨까지 쓴 양. progress는 만렙까지 쓸 양 중 이미 쓴 비율(0~1)
interface Spent extends Total { unit: string, sub: string, progress: number }
defineProps<{ totals: Total[], spent?: Spent[], hint: string }>()
defineEmits<{ reset: [] }>()
</script>

<template>
  <div class="header">
    <div v-if="spent?.length" class="spent" title="막대는 만렙까지 쓸 양 중 지금까지 쓴 비율이에요">
      <div v-for="s in spent" :key="s.label" class="fig">
        <span class="label">쓴 {{ s.label }}</span>
        <b class="value">{{ s.value }}<small>{{ s.unit }}</small></b>
        <span class="bar"><i :style="{ width: `${Math.min(100, s.progress * 100)}%` }" /></span>
        <small class="pct">{{ s.progress >= 1 ? '만렙' : `만렙까지 ${Math.floor(s.progress * 100)}%` }}<template v-if="s.sub"> · {{ s.sub }}</template></small>
      </div>
    </div>
    <div class="goal">
      <span v-for="total in totals" :key="total.label" class="total">{{ total.label }} <b>{{ total.value }}</b></span>
      <span class="tools">
        <i class="tip" :title="`${hint} · 줄무늬는 이미 올린 레벨`">i</i>
        <button type="button" class="reset" @click="$emit('reset')">모두 만렙으로</button>
      </span>
    </div>
  </div>
</template>

<style scoped>
.header {
  display: grid;
  gap: 16px;
}
.spent {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.fig {
  display: grid;
  gap: 4px;
  min-width: 0;
  padding: 0 20px;
}
.fig:first-child {
  padding-left: 0;
}
.fig + .fig {
  border-left: 1px solid var(--panel-line);
}
.label {
  color: var(--sub);
  font-size: 12.5px;
}
.value {
  display: flex;
  align-items: baseline;
  gap: 3px;
  font-family: var(--f-title);
  font-size: 24px;
  letter-spacing: -0.03em;
  white-space: nowrap;
}
.value small {
  color: var(--sub);
  font-family: var(--f-body);
  font-size: 12px;
}
.bar {
  display: block;
  height: 4px;
  margin-top: 4px;
  overflow: hidden;
  background: var(--panel-line);
  border-radius: 2px;
}
.bar i {
  display: block;
  height: 100%;
  background: var(--gold);
  border-radius: 2px;
  transition: width var(--normal) var(--ease-out);
}
.pct {
  overflow: hidden;
  color: var(--faint);
  font-size: 12px;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.goal {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 16px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--panel-line);
  color: var(--sub);
  font-size: 12.5px;
}
.total b {
  margin-left: 2px;
  color: var(--text);
}
.tools {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  margin-left: auto;
}
.tip {
  display: inline-grid;
  place-items: center;
  width: 15px;
  height: 15px;
  border: 1px solid var(--tip-line);
  border-radius: 50%;
  color: var(--faint);
  font-size: 10px;
  font-style: normal;
  font-weight: 700;
  cursor: help;
}
.reset {
  padding: 0;
  background: none;
  border: 0;
  color: var(--gold);
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}
.reset:hover {
  text-decoration: underline;
}
@media (max-width: 359px) {
  .spent {
    grid-template-columns: 1fr;
  }
  .fig + .fig {
    padding-left: 0;
    border-left: 0;
  }
}
</style>
