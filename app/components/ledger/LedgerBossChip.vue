<script setup lang="ts">
import type { BossClear, BossPick } from '#shared/types'
import { DIFFICULTY_LABELS, crystalPrice, findBoss, type BossDifficulty } from '#shared/data/bosses'

const props = defineProps<{ pick: BossPick & { boss: { cycle: 'weekly' | 'monthly' }, clear?: BossClear, takenOn?: string }, busy: boolean, big?: boolean }>()
const emit = defineEmits<{ toggle: [], loot: [clear: BossClear] }>()

const price = computed(() => crystalPrice(props.pick.bossId, props.pick.difficulty, props.pick.party) ?? 0)
const name = computed(() => findBoss(props.pick.bossId)?.name ?? props.pick.bossId)
// 난이도는 짧게: 익스트림 → 익스
const level = computed(() => (props.pick.difficulty === 'extreme' ? '익스' : DIFFICULTY_LABELS[props.pick.difficulty as BossDifficulty] ?? ''))
const label = computed(() => bossLabel(props.pick.bossId, props.pick.difficulty))
const toggleTitle = computed(() => (props.pick.takenOn ? `이번 달은 ${formatDay(props.pick.takenOn)}에 잡았어요 · 그 주에서 풀 수 있어요` : `${label.value} · ${props.pick.party}인 · ${formatKoreanNumber(price.value)}`))
const loot = computed(() => props.pick.clear?.loot ?? [])
// 물욕은 잡은 뒤에만 적는다(저장 중인 체크는 아직 기록 id가 없다)
const lootReady = computed(() => !!props.pick.clear && !props.pick.clear.id.startsWith('pending-'))
const lootTitle = computed(() => (loot.value.length ? loot.value.map(l => l.item).join(', ') : props.pick.clear ? '이 보스에서 나온 물욕 적기' : '잡은 뒤에 물욕을 적을 수 있어요'))
</script>

<template>
  <div class="cell" :class="{ done: pick.clear, taken: pick.takenOn, big }">
    <button type="button" class="toggle" :aria-pressed="!!pick.clear" :aria-busy="busy" :disabled="!!pick.takenOn" :title="toggleTitle" @click="emit('toggle')">
      <span v-if="big" class="cycle">월간</span>
      <span class="mark">
        <LedgerBossEmblem :boss-id="pick.bossId" :size="big ? 40 : 28" />
        <i v-if="pick.clear" class="check" aria-hidden="true">✓</i>
      </span>
      <span class="text">
        <b>{{ name }}</b>
        <small v-if="pick.takenOn">{{ formatDay(pick.takenOn) }} 잡음</small>
        <small v-else>{{ level }} · {{ formatShortNumber(price) }}<span v-if="pick.party > 1" class="party">{{ pick.party }}인</span></small>
      </span>
    </button>
    <!-- 보스마다 물욕 칸이 붙어 있다. 잡은 뒤에 눌러 적고, 적은 물욕은 아이콘으로 남는다 -->
    <button
      type="button"
      class="loot"
      :class="{ has: loot.length }"
      :disabled="!lootReady"
      :title="lootTitle"
      :aria-label="`${label} 물욕템 기록`"
      @click="pick.clear && emit('loot', pick.clear)"
    >
      <!-- 보스 아래 띠: 적은 물욕 아이콘을 옆으로 늘어놓고 끝에 + 를 둔다. 여러 개 먹어도 띠 안에서만 늘어난다 -->
      <LedgerLootIcon v-for="(l, i) in loot.slice(0, 4)" :key="i" :item="l.item" :size="16" />
      <small v-if="loot.length > 4" class="more">+{{ loot.length - 4 }}</small>
      <span class="plus">{{ !loot.length && lootReady ? '+ 물욕' : '+' }}</span>
    </button>
  </div>
</template>

<style scoped>
/* 칸 하나 = 위 보스 누르는 자리 + 아래 물욕 띠. 테두리는 칸 전체에 */
.cell {
  display: flex;
  flex-direction: column;
  min-width: 0;
  height: 70px;
  overflow: hidden;
  border: 1px dashed var(--tip-line);
  border-radius: 10px;
  color: var(--faint);
  transition: background var(--fast) ease, border-color var(--fast) ease, color var(--fast) ease;
}
.cell:hover:not(.taken) {
  border-color: var(--sub);
}
/* 잡은 칸은 강조 색을 옅게 깔고 테두리·체크로 한눈에 갈리게 한다 */
.cell.done {
  background: linear-gradient(180deg, color-mix(in srgb, var(--gold) 9%, var(--win)), var(--win));
  border: 1px solid color-mix(in srgb, var(--gold) 40%, var(--panel-line));
  color: var(--text);
}
.cell.done:hover {
  border-color: var(--gold);
}
/* 이번 달 다른 주에 잡은 월간 보스는 이 주엔 누를 수 없다 */
.cell.taken {
  border-style: solid;
  border-color: var(--panel-line);
}
.toggle {
  display: flex;
  flex: 1;
  align-items: center;
  gap: 7px;
  min-width: 0;
  padding: 0 4px 0 7px;
  background: none;
  border: 0;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.toggle[aria-busy="true"] {
  cursor: progress;
}
.toggle:disabled {
  cursor: default;
}
.mark {
  position: relative;
  display: grid;
  flex: none;
  transition: opacity var(--fast) ease, filter var(--fast) ease;
}
.check {
  position: absolute;
  right: -4px;
  bottom: -4px;
  display: grid;
  place-items: center;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--gold);
  box-shadow: 0 0 0 2px var(--page);
  color: var(--on-gold);
  font-size: 10px;
  font-style: normal;
  font-weight: 800;
  animation: pop 0.25s var(--ease-spring);
}
@keyframes pop {
  from { transform: scale(0.4); }
}
.cell:not(.done) .mark {
  opacity: 0.4;
  filter: grayscale(1);
}
.text {
  display: grid;
  min-width: 0;
  line-height: 1.25;
}
.text b {
  overflow: hidden;
  font-size: 13px;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.text small {
  overflow: hidden;
  font-size: 11.5px;
  letter-spacing: -0.02em;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.done .text small {
  color: color-mix(in srgb, var(--gold) 70%, var(--text));
}
/* 파티 인원은 결정석 옆 작은 꼬리표로. 혼자면 안 붙인다 */
.party {
  display: inline-block;
  margin-left: 5px;
  padding: 0 4px;
  border-radius: 4px;
  background: color-mix(in srgb, var(--text) 9%, transparent);
  color: var(--sub);
  font-size: 10.5px;
  font-weight: 700;
  line-height: 15px;
  vertical-align: 1px;
}
.done .party {
  background: color-mix(in srgb, var(--gold) 18%, transparent);
  color: var(--gold);
}
.loot {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: center;
  gap: 3px;
  height: 22px;
  margin: 0 5px 5px;
  padding: 0 6px;
  background: color-mix(in srgb, var(--sunk) 70%, transparent);
  border: 0;
  border-radius: 6px;
  color: var(--faint);
  font: 600 11.5px/1 var(--f-body);
  cursor: pointer;
  transition: background var(--fast) ease, color var(--fast) ease;
}
.done .loot {
  color: var(--sub);
}
.loot:hover:not(:disabled) {
  background: var(--gold);
  color: var(--on-gold);
}
.loot:disabled {
  color: var(--panel-line);
  cursor: default;
}
.loot.has {
  background: color-mix(in srgb, var(--gold) 16%, var(--sunk));
  color: var(--gold);
}
.loot.has .plus {
  margin-left: 2px;
  font-size: 13px;
}
.more {
  font-size: 10px;
}
/* 월간 칸은 두 줄 높이, 물욕 띠는 주간과 같이 아래 */
.big {
  height: 148px;
}
.big .toggle {
  position: relative;
  flex-direction: column;
  justify-content: center;
  gap: 8px;
  padding: 14px 6px 6px;
  text-align: center;
}
.big .text {
  justify-items: center;
  gap: 2px;
}
.big .text b {
  font-size: 14px;
}
/* 월간 칸 왼쪽 위 작은 꼬리표 */
.cycle {
  position: absolute;
  top: 7px;
  left: 8px;
  color: var(--faint);
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.02em;
}
.big.done .cycle {
  color: var(--gold);
}
.big .check {
  width: 18px;
  height: 18px;
  font-size: 11px;
}
.big.done {
  background: linear-gradient(180deg, color-mix(in srgb, var(--gold) 16%, var(--win)), var(--win));
  border-color: color-mix(in srgb, var(--gold) 70%, var(--panel-line));
}
.big .loot {
  height: 26px;
  font-size: 12px;
}
</style>
