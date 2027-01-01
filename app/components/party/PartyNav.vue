<script setup lang="ts">
// 레다봇 화면 셋을 오가는 탭. 파티장 화면은 파티장에게만 보인다
const props = defineProps<{ partyId: string, current: 'time' | 'split' | 'lead', leader: boolean }>()

const tabs = computed(() => [
  { key: 'time', label: '보스 시간' },
  { key: 'split', label: '분배금' },
  ...(props.leader ? [{ key: 'lead', label: '파티장' }] : []),
])
</script>

<template>
  <nav class="nav" aria-label="레다봇 화면">
    <NuxtLink
      v-for="tab in tabs"
      :key="tab.key"
      :to="{ path: `/party/${tab.key}`, query: { p: partyId } }"
      :class="{ on: tab.key === current }"
      :aria-current="tab.key === current ? 'page' : undefined"
    >
      {{ tab.label }}
    </NuxtLink>
  </nav>
</template>

<style scoped>
.nav {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: 1fr;
  gap: 4px;
  padding: 4px;
  background: var(--panel);
  border: 1px solid var(--panel-line);
  border-radius: 10px;
}
.nav a {
  display: grid;
  place-items: center;
  min-height: 36px;
  border-radius: 7px;
  color: var(--sub);
  font-size: 14px;
  text-decoration: none;
}
.nav a.on {
  background: var(--gold);
  color: var(--on-gold);
}
</style>
