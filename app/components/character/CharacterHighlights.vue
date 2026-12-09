<script setup lang="ts">
import type { CharacterDetail } from '#shared/types'

const props = defineProps<{ character: CharacterDetail }>()

const HIGHLIGHTS = [
  { name: '보스 몬스터 데미지', label: '보스 공격력', unit: '%' },
  { name: '방어율 무시', label: '방어율 무시', unit: '%' },
  { name: '최종 데미지', label: '최종 데미지', unit: '%' },
  { name: '크리티컬 데미지', label: '크리 데미지', unit: '%' },
  { name: '스타포스', label: '스타포스', unit: '' },
  { name: '아케인포스', label: '아케인', unit: '' },
  { name: '어센틱포스', label: '어센틱', unit: '' },
  { name: '추가 경험치 획득', label: '추가 경험치', unit: '%' },
]

const rows = computed(() => HIGHLIGHTS.flatMap(({ name, label, unit }) => {
  const value = props.character.stats.find(s => s.name === name)?.value
  return value === undefined ? [] : [{ name, label, value: `${Number(value).toLocaleString('ko-KR')}${unit}` }]
}))
</script>

<template>
  <section class="sec">
    <h3>주요 능력치</h3>
    <dl class="two">
      <div v-for="r in rows" :key="r.name"><dt>{{ r.label }}</dt><dd>{{ r.value }}</dd></div>
    </dl>
    <dl class="one">
      <div><dt>유니온</dt><dd>{{ character.unionGrade ?? '' }} <span class="faint">{{ character.unionLevel?.toLocaleString('ko-KR') ?? '-' }}</span></dd></div>
      <div><dt>무릉도장</dt><dd :class="{ faint: !character.dojangFloor }">{{ character.dojangFloor ? `${character.dojangFloor}층` : '기록 없음' }}</dd></div>
    </dl>
  </section>
</template>

<style scoped>
.sec {
  display: grid;
  gap: 8px;
}
h3 {
  margin: 0;
  font-family: var(--f-title);
  font-size: 15px;
}
dl {
  display: grid;
  margin: 0;
}
.two {
  grid-template-columns: 1fr 1fr;
  column-gap: 22px;
}
dl > div {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  min-width: 0;
  padding: 7px 0;
  border-bottom: 1px solid var(--panel-line);
  font-size: 13.5px;
}
.two > div:nth-last-child(-n + 2),
.one > div:last-child {
  border-bottom: 0;
}
.one {
  margin-top: 4px;
  border-top: 1px solid var(--panel-line);
}
dt {
  overflow: hidden;
  color: var(--sub);
  white-space: nowrap;
  text-overflow: ellipsis;
}
dd {
  flex: none;
  margin: 0;
  font-weight: 700;
}
.faint {
  color: var(--faint);
  font-weight: 500;
}
</style>
