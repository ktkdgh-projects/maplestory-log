<script setup lang="ts">
import type { LedgerSettings } from '#shared/types'

// 가계부 페이지 제목 옆에 붙는 보유 메소. 누르면 보유 메소를 맞추는 창이 열린다
const props = defineProps<{ settings: LedgerSettings | null }>()
const emit = defineEmits<{ changed: [] }>()

const settingsOpen = ref(false)
const balance = computed(() => props.settings?.balance ?? null)
</script>

<template>
  <div class="wallet">
    <button type="button" class="balance" :title="balance ? `${formatDay(balance.checkedAt)}에 맞춘 ${formatKoreanNumber(balance.checked)}부터 계산 · 눌러서 다시 맞추기` : '보유 메소를 맞추면 지금 보유 메소를 보여 드려요'" @click="settingsOpen = true">
      <span class="balance-label">보유 메소</span>
      <b v-if="balance">{{ formatKoreanNumber(balance.current) }}</b>
      <span v-else class="balance-empty">맞추기</span>
      <span class="gear" aria-hidden="true">⚙</span>
    </button>
    <LedgerSettingsModal v-model="settingsOpen" :settings="settings" @saved="emit('changed')" />
  </div>
</template>

<style scoped>
.wallet {
  display: flex;
  align-items: center;
}
.balance {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 32px;
  padding: 0 10px;
  background: none;
  border: 1px solid transparent;
  border-radius: 8px;
  color: var(--text);
  font: inherit;
  white-space: nowrap;
  cursor: pointer;
  transition: border-color var(--fast) ease, background var(--fast) ease;
}
.balance:hover {
  background: var(--win);
  border-color: var(--panel-line);
}
.balance-label {
  color: var(--sub);
  font-size: 13px;
}
.balance b {
  color: var(--text);
  font-family: var(--f-title);
  font-size: 16px;
}
.balance-empty {
  color: var(--gold);
  font-family: var(--f-title);
}
.gear {
  color: var(--faint);
  font-size: 12px;
}
</style>
