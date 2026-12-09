<script setup lang="ts">
const props = defineProps<{ level: number, rate: number, levelUpDate?: string | null }>()
const width = computed(() => `${Math.min(Math.max(props.rate, 0), 100)}%`)
</script>

<template>
  <div class="exp" role="meter" :aria-valuenow="rate" aria-valuemin="0" aria-valuemax="100" :aria-label="`레벨 ${level} 경험치`">
    <div class="row">
      <span>경험치 <b>{{ rate.toFixed(3) }}%</b></span>
      <span v-if="levelUpDate" title="최근 7일 속도로 잡은 날짜예요">{{ formatDay(levelUpDate) }} 레벨업 예상</span>
    </div>
    <div class="track">
      <div class="fill" :style="{ width }" />
    </div>
  </div>
</template>

<style scoped>
.exp {
  display: grid;
  gap: 8px;
}
.row {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  color: var(--sub);
  font-size: 12.5px;
}
.row b {
  color: var(--text);
}
.track {
  height: 4px;
  overflow: hidden;
  background: var(--panel-line);
  border-radius: 2px;
}
.fill {
  height: 100%;
  min-width: 3px;
  background: var(--gold);
  border-radius: 2px;
  transform-origin: left;
  animation: grow-x 0.9s var(--ease-out) 0.15s both;
  transition: width 0.8s var(--ease-out);
}
</style>
