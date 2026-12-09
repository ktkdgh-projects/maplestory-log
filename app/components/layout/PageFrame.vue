<script setup lang="ts">
// 창 상자 없이 페이지 제목과 본문만. 한 화면에 맞추는 페이지는 class="fit"을 같이 준다.
// 템플릿 맨 위에 주석을 두면 뿌리가 여러 개가 되어 페이지 전환이 멈추므로 주석은 여기에만 둔다
defineProps<{ title: string }>()
</script>

<template>
  <section class="frame">
    <header class="frame-h">
      <h1>{{ title }}</h1>
      <div v-if="$slots.lead" class="frame-lead"><slot name="lead" /></div>
      <div v-if="$slots.actions" class="frame-a"><slot name="actions" /></div>
    </header>
    <div class="frame-b">
      <slot />
    </div>
  </section>
</template>

<style scoped>
.frame {
  display: flex;
  flex-direction: column;
  gap: 18px;
  min-width: 0;
  min-height: 0;
}
.frame-h {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 20px;
}
.frame-h h1 {
  margin: 0;
  font-family: var(--f-title);
  font-size: 24px;
  letter-spacing: -0.03em;
  line-height: 1.2;
}
/* 제목 바로 옆에 붙는 것(보유 메소 등) */
.frame-lead {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.frame-a {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 16px;
  margin-left: auto;
  color: var(--sub);
  font-size: 14px;
}
.frame-b {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 18px;
  min-width: 0;
  min-height: 0;
}
@media (max-width: 640px) {
  .frame-h h1 {
    font-size: 21px;
  }
}
</style>
