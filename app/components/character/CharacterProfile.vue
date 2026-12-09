<script setup lang="ts">
import type { CharacterDetail } from '#shared/types'
import { findBestPresetCombo } from '#shared/calc/combatPower'

const props = defineProps<{ character: CharacterDetail }>()

const best = computed(() => findBestPresetCombo(props.character))
// 더 센 조합이 있으면 큰 숫자는 그 조합의 전투력으로 보여준다
const upgrade = computed(() => (best.value && !best.value.current && props.character.combatPower ? best.value : null))
// 추산과 3% 안으로 맞는 가장 최근 실제 기록을 쓴다. 템을 팔거나 빼서 스펙이 바뀐 뒤의 옛 기록은 어긋나서 걸러진다
const RECORD_TOLERANCE = 0.03
const recorded = computed(() => {
  const estimated = upgrade.value?.value
  if (!estimated) return null
  return props.character.recentPowers?.find(record => Math.abs(record.value - estimated) / estimated <= RECORD_TOLERANCE) ?? null
})
const gain = computed(() => {
  const current = props.character.combatPower
  const target = recorded.value?.value ?? upgrade.value?.value
  return target && current ? Math.round(((target - current) / current) * 100) : 0
})
// 추산은 실제와 1% 안팎 차이 나므로 10만 단위로 반올림해 대략인 값임을 드러낸다
const estimate = computed(() => formatKoreanNumber(Math.round((upgrade.value?.value ?? 0) / 100_000) * 100_000))
</script>

<template>
  <div class="profile">
    <div class="who">
      <CharacterThumb :src="character.imageUrl" :height="56" crop="head" class="face" />
      <div class="who-text">
        <h2 class="name">{{ character.name }}</h2>
        <span class="meta">{{ character.job }} · Lv.{{ character.level }} · {{ character.world }}<template v-if="character.guild"> · {{ character.guild }}</template></span>
      </div>
    </div>

    <div class="power">
      <span class="label">
        {{ upgrade ? '전투력 · 가장 센 조합' : '전투력 · 지금 착용' }}
        <HoverInfo v-if="recorded" title="실제 기록" align="left">
          <span class="mark">{{ formatDay(recorded.date) }} 기록</span>
          <template #info>
            <span>이 조합의 추산과 맞는 가장 최근 실제 전투력이에요</span>
          </template>
        </HoverInfo>
        <HoverInfo v-else-if="upgrade" title="추산 전투력" align="left">
          <span class="mark">추산 ⓘ</span>
          <template #info>
            <span>장착 정보로 계산한 값이라 실제와 1% 정도 차이 날 수 있어요</span>
          </template>
        </HoverInfo>
      </span>
      <b v-if="recorded" class="big">{{ formatKoreanNumber(recorded.value) }}</b>
      <b v-else-if="upgrade" class="big"><small class="about">약</small>{{ estimate }}</b>
      <b v-else class="big">{{ character.combatPower === null ? '-' : formatKoreanNumber(character.combatPower) }}</b>
      <p v-if="upgrade" class="combo"><b class="up">+{{ gain }}%</b> 장비 프리셋 {{ upgrade.equipPreset }} · 어빌리티 {{ upgrade.abilityPreset }}로 바꾸면 <span class="faint">(지금 {{ formatKoreanNumber(character.combatPower!) }})</span></p>
      <p v-else-if="best" class="combo"><b>지금 조합이 가장 세요</b> · 장비 프리셋 {{ best.equipPreset }} · 어빌리티 {{ best.abilityPreset }}</p>
      <p v-else class="combo faint">이 직업은 프리셋 조합을 비교할 수 없어요</p>
    </div>

    <ExpBar :level="character.level" :rate="character.expRate" :level-up-date="character.levelUpDate ?? null" />
  </div>
</template>

<style scoped>
.profile {
  display: grid;
  gap: 20px;
}
.who {
  display: grid;
  grid-template-columns: 56px minmax(0, 1fr);
  align-items: center;
  gap: 14px;
}
.face {
  width: 56px;
  background: var(--win);
  border-radius: 12px;
}
.who-text {
  display: grid;
  min-width: 0;
}
.name {
  margin: 0;
  font-family: var(--f-title);
  font-size: 28px;
  letter-spacing: -0.035em;
  line-height: 1.15;
}
.meta {
  overflow: hidden;
  color: var(--sub);
  font-size: 13px;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.power {
  display: grid;
  gap: 4px;
}
.label {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--sub);
  font-size: 12.5px;
}
.mark {
  color: var(--faint);
  font-size: 12px;
  cursor: help;
}
.big {
  font-family: var(--f-title);
  font-size: 32px;
  letter-spacing: -0.035em;
  line-height: 1.15;
}
.about {
  margin-right: 6px;
  color: var(--sub);
  font-size: 15px;
}
.combo {
  margin: 0;
  color: var(--sub);
  font-size: 12.5px;
  line-height: 1.5;
}
.combo b {
  color: var(--text);
}
.combo b.up {
  color: var(--gain);
}
.faint {
  color: var(--faint);
}
/* 기록 날짜 설명 말풍선이 첫 기둥 밖으로 삐져나가 좌우 스크롤을 만들지 않게 폭을 줄인다 */
.power :deep(.card) {
  min-width: 0;
  width: 200px;
}
</style>
