<script setup lang="ts">
import type { CharacterDetail } from '#shared/types'

defineProps<{ character: CharacterDetail }>()

const TABS = ['헥사', '심볼', '스탯', '유니온'] as const
const tab = ref<typeof TABS[number]>('헥사')
const options = TABS.map(name => ({ value: name, label: name }))
</script>

<template>
  <section class="detail">
    <header class="head">
      <CharacterSeg v-model="tab" tabs label="상세 탭" :options="options" />
      <!-- 헥사·심볼은 넥슨 값에 비용 계산을 더한 것 -->
      <span class="when" :title="`넥슨 Open API${tab === '헥사' || tab === '심볼' ? ' · 비용은 계산' : ''} · 1시간마다 새로 불러와요`">{{ formatDateTime(character.fetchedAt) }} 기준</span>
    </header>

    <div class="tab-body scroll-fade" role="tabpanel" :aria-label="tab">
      <Transition name="fade" mode="out-in">
        <CharacterHexaPanel v-if="tab === '헥사'" :cores="character.hexaCores" />
        <CharacterSymbolPanel v-else-if="tab === '심볼'" :symbols="character.symbols" />
        <CharacterStatPanel v-else-if="tab === '스탯'" :stats="character.stats" />
        <CharacterUnionPanel v-else :ocid="character.ocid" :world="character.world" :union-level="character.unionLevel" :union-grade="character.unionGrade" />
      </Transition>
    </div>
  </section>
</template>

<style scoped>
.detail {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-height: 0;
}
.head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
}
.when {
  margin-left: auto;
  color: var(--faint);
  font-size: 12px;
  cursor: help;
}
/* 스크롤 막대가 오른쪽 숫자에 붙지 않게 막대 앞에 여백을 둔다 */
.tab-body {
  flex: 1;
  min-height: 0;
  padding-right: 12px;
  overflow-y: auto;
  scrollbar-gutter: stable;
  scrollbar-width: thin;
}
</style>
