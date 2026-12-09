<script setup lang="ts">
defineProps<{ title: string, sub?: string, fill?: boolean }>()
</script>

<template>
  <section class="win" :class="{ fill }">
    <header class="win-t">
      <h2 class="ellipsis">{{ title }}</h2>
      <span v-if="sub || $slots.sub" class="win-sub ellipsis"><slot name="sub">{{ sub }}</slot></span>
    </header>
    <div class="win-b">
      <slot />
    </div>
  </section>
</template>

<style scoped>
/* 창: 제목줄 색·점·그라데이션 없이 얇은 선 하나로만 나눈 칸 */
.win {
  min-width: 0;
  overflow: hidden;
  background: var(--page);
  border: 1px solid var(--win-line);
  border-radius: 14px;
  animation: rise-in 0.4s var(--ease-out) backwards;
}
.win-t {
  display: flex;
  align-items: baseline;
  gap: 10px;
  min-width: 0;
  padding: 16px 20px 4px;
}
.win-t h2 {
  min-width: 0;
  margin: 0;
  color: var(--text);
  font-family: var(--f-title);
  font-size: 17px;
  letter-spacing: -0.02em;
}
.win-sub {
  flex-shrink: 1;
  min-width: 0;
  margin-left: auto;
  color: var(--sub);
  font-size: 13px;
}
.win-b {
  display: grid;
  align-content: start;
  gap: 14px;
  min-width: 0;
  padding: 12px 20px 18px;
}
.fill {
  display: flex;
  flex-direction: column;
  min-height: 0;
}
.fill .win-b {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 0;
}
@media (max-width: 480px) {
  .win-sub {
    display: none;
  }
  .win-t {
    padding: 14px 14px 2px;
  }
  .win-b {
    padding: 10px 14px 14px;
  }
}
</style>
