<script setup lang="ts" generic="T extends string | number">
// 고르는 칸(세그먼트). tabs면 탭 목록으로 읽힌다
defineProps<{ options: { value: T, label: string, disabled?: boolean }[], label: string, tabs?: boolean }>()
const model = defineModel<T>({ required: true })
</script>

<template>
  <div class="seg" :role="tabs ? 'tablist' : 'group'" :aria-label="label">
    <button
      v-for="o in options"
      :key="o.value"
      type="button"
      :class="{ on: model === o.value }"
      :disabled="o.disabled"
      :role="tabs ? 'tab' : undefined"
      :aria-selected="tabs ? model === o.value : undefined"
      :aria-pressed="tabs ? undefined : model === o.value"
      @click="model = o.value"
    >
      {{ o.label }}
    </button>
  </div>
</template>

<style scoped>
.seg {
  display: inline-flex;
  flex: none;
  gap: 2px;
  padding: 3px;
  background: var(--sunk);
  border: 1px solid var(--panel-line);
  border-radius: 9px;
}
.seg button {
  min-height: 28px;
  padding: 0 12px;
  background: none;
  border: 0;
  border-radius: 6px;
  color: var(--sub);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  transition: color var(--fast) ease, background var(--fast) ease;
}
.seg button:hover:not(:disabled) {
  color: var(--text);
}
.seg button.on {
  background: var(--win);
  color: var(--text);
  box-shadow: 0 0 0 1px var(--tip-line);
}
.seg button:disabled {
  opacity: 0.35;
  cursor: default;
}
@media (pointer: coarse) {
  .seg button {
    min-height: 34px;
  }
}
</style>
