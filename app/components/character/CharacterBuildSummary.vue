<script setup lang="ts">
import type { CharacterDetail } from '#shared/types'

const props = defineProps<{ character: CharacterDetail }>()

const tabs = computed(() => [
  { value: 'ability', label: '어빌리티', show: props.character.abilityPresets.some(p => p.length) },
  { value: 'link', label: `링크 스킬 ${props.character.linkSkills.length}`, show: props.character.linkSkills.length > 0 },
].filter(tab => tab.show))
const tab = ref(tabs.value[0]?.value ?? 'ability')
const abilityPreset = ref(props.character.abilityPresetNo)
const linkPicked = ref(0)
const pickedLink = computed(() => props.character.linkSkills[linkPicked.value])
// 세트 효과는 늘 보이게 두고, 한 부위만 낀 세트는 한 줄로 묶는다
const sets = computed(() => props.character.setEffects.filter(s => s.count > 1))
const singles = computed(() => props.character.setEffects.filter(s => s.count <= 1))
</script>

<template>
  <div class="build">
    <section v-if="tabs.length" class="sec">
      <header class="head">
        <CharacterSeg v-model="tab" tabs label="빌드 정보" :options="tabs" />
        <span v-if="tab === 'ability'" class="presets" role="group" aria-label="어빌리티 프리셋">
          <button
            v-for="(_, i) in character.abilityPresets"
            :key="i"
            type="button"
            :class="{ on: abilityPreset === i + 1, using: i + 1 === character.abilityPresetNo }"
            :aria-pressed="abilityPreset === i + 1"
            :title="i + 1 === character.abilityPresetNo ? '사용 중인 프리셋' : undefined"
            @click="abilityPreset = i + 1"
          >
            프리셋 {{ i + 1 }}
          </button>
        </span>
      </header>
      <div class="body" role="tabpanel">
        <ul v-if="tab === 'ability'" :key="abilityPreset" class="lines">
          <li v-for="(line, k) in character.abilityPresets[abilityPreset - 1]" :key="k">
            <span class="grade" :style="{ '--tone': potentialGradeColor(line.grade) ?? 'var(--tip-line)' }">{{ line.grade }}</span>
            <span class="line-text">{{ line.value }}</span>
          </li>
          <li v-if="!character.abilityPresets[abilityPreset - 1]?.length" class="faint">비어 있어요</li>
        </ul>
        <div v-else class="link-view">
          <ul class="links">
            <li v-for="(skill, i) in character.linkSkills" :key="skill.name">
              <button type="button" class="item" :aria-pressed="linkPicked === i" @click="linkPicked = i">
                <img :src="skill.icon" alt="">
                <span class="ellipsis">{{ skill.name }}</span>
                <b>Lv.{{ skill.level }}</b>
              </button>
            </li>
          </ul>
          <p class="detail" aria-live="polite">
            <b>{{ pickedLink?.name }}</b>
            <span>{{ pickedLink?.effect || '효과 정보가 없어요' }}</span>
          </p>
        </div>
      </div>
    </section>

    <section v-if="character.setEffects.length" class="sec fill">
      <header class="head">
        <h3>세트 효과</h3>
        <HoverInfo v-if="singles.length" title="한 부위만 낀 세트" align="right" class="singles">
          <span class="faint small">1개만 낀 세트 {{ singles.length }}개</span>
          <template #info>
            <span v-for="s in singles" :key="s.name">{{ s.name }} {{ s.count }}/{{ s.max }}</span>
          </template>
        </HoverInfo>
      </header>
      <ul class="sets">
        <li v-for="set in sets" :key="set.name">
          <HoverInfo :title="set.name" align="left">
            <span class="set-row">
              <span class="set-name ellipsis">{{ set.name }}</span>
              <span class="pips" aria-hidden="true"><i v-for="n in set.max" :key="n" :class="{ on: n <= set.count }" /></span>
              <span class="set-count"><b>{{ set.count }}</b> / {{ set.max }}</span>
            </span>
            <template #info>
              <span v-for="line in set.active" :key="line" class="effect">{{ line }}</span>
              <span v-if="!set.active.length" class="faint">적용 중인 효과가 없어요</span>
            </template>
          </HoverInfo>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
/* 기둥 남은 높이를 채우고, 넘치면 세트 효과 목록만 안에서 스크롤된다(기둥 전체가 스크롤되지 않게) */
.build {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 18px;
  min-height: 0;
}
.sec.fill {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
}
.sec.fill .sets {
  min-height: 0;
  overflow-y: auto;
  padding-right: 12px;
  scrollbar-gutter: stable;
  scrollbar-width: thin;
}
.sec {
  display: grid;
  gap: 8px;
  min-width: 0;
}
.head {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 36px;
}
.head h3 {
  margin: 0;
  font-family: var(--f-title);
  font-size: 15px;
}
.presets,
.singles {
  margin-left: auto;
}
.presets {
  display: flex;
  gap: 12px;
}
.presets button {
  position: relative;
  padding: 0;
  background: none;
  border: 0;
  color: var(--faint);
  font: inherit;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
}
.presets button.on {
  color: var(--text);
}
/* 사용 중인 프리셋에는 강조 점 */
.presets button.using::after {
  content: "";
  position: absolute;
  top: -1px;
  right: -6px;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--gold);
}
ul {
  margin: 0;
  padding: 0;
  list-style: none;
}
.lines li {
  display: flex;
  align-items: baseline;
  gap: 12px;
  min-width: 0;
  padding: 7px 0;
  border-bottom: 1px solid var(--panel-line);
  font-size: 13.5px;
}
.lines li:last-child {
  border-bottom: 0;
}
.grade {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 6px;
  width: 64px;
  color: var(--sub);
  font-size: 12px;
}
.grade::before {
  content: "";
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--tone);
}
.line-text {
  min-width: 0;
  line-height: 1.4;
}
/* 탭을 바꿔도 기둥 높이가 그대로이게 본문 높이를 어빌리티 세 줄에 맞춰 고정하고, 링크 스킬은 목록과 설명을 나란히 둔다 */
.body {
  height: 106px;
}
.link-view {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 12px;
  height: 100%;
}
.links {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-auto-rows: 34px;
  max-height: 100%;
  overflow-y: auto;
  scrollbar-width: thin;
  padding-right: 10px;
}
.item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  height: 100%;
  min-width: 0;
  padding: 0 6px;
  background: none;
  border: 0;
  border-radius: 6px;
  color: var(--text);
  font: inherit;
  font-size: 13px;
  text-align: left;
  cursor: pointer;
}
.item:hover,
.item[aria-pressed="true"] {
  background: var(--win);
}
.item img {
  flex: none;
  width: 24px;
  height: 24px;
  object-fit: contain;
}
.item span {
  flex: 1;
  min-width: 0;
}
.item b {
  flex: none;
  color: var(--sub);
  font-size: 12px;
}
/* 높이를 잡아 둬서 다른 칸을 눌러도 위가 들썩이지 않는다 */
.detail {
  display: grid;
  align-content: start;
  gap: 1px;
  height: 100%;
  margin: 0;
  padding: 8px 12px;
  overflow-y: auto;
  background: var(--sunk);
  border-radius: 8px;
  color: var(--sub);
  font-size: 12.5px;
  line-height: 1.5;
  scrollbar-width: thin;
  padding-right: max(10px, 12px);
}
.detail b {
  color: var(--text);
  font-size: 13px;
}
.detail span,
.effect {
  white-space: pre-line;
}
.sets li {
  border-bottom: 1px solid var(--panel-line);
}
.sets li:last-child {
  border-bottom: 0;
}
.set-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto 48px;
  align-items: center;
  gap: 14px;
  padding: 7px 0;
  font-size: 13.5px;
  cursor: help;
}
.set-name {
  font-weight: 600;
}
.pips {
  display: flex;
  gap: 3px;
}
.pips i {
  width: 10px;
  height: 4px;
  border-radius: 2px;
  background: var(--tip-line);
}
.pips i.on {
  background: var(--gold);
}
.set-count {
  color: var(--sub);
  font-size: 12.5px;
  text-align: right;
}
.set-count b {
  color: var(--text);
}
.faint {
  color: var(--faint);
}
.small {
  font-size: 12.5px;
  cursor: help;
}
</style>
