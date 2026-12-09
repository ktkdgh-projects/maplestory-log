<script setup lang="ts">
import type { BossClear, BossPick, BossRosterCharacter } from '#shared/types'
import { WEEKLY_BOSS_LIMIT, crystalPrice } from '#shared/data/bosses'

const props = defineProps<{
  row: {
    character: BossRosterCharacter
    bosses: (BossPick & { boss: { cycle: 'weekly' | 'monthly' }, clear?: BossClear, takenOn?: string })[]
    weeklyDone: number
    weeklyTotal: number
    complete: boolean
    crystal: number
    loot: number
  }
  characters: number
  // 지난 주는 그 주 세팅을 보여 주기만 하고 명단·세팅은 못 고친다
  editable: boolean
  first: boolean
  last: boolean
  open: boolean
  dragging: boolean
  inflight: Set<string>
  others: BossRosterCharacter[]
}>()
const emit = defineEmits<{
  dragStart: [event: DragEvent]
  dragOver: []
  dragDrop: []
  dragEnd: []
  move: [delta: number, event: Event]
  toggleSetup: []
  remove: []
  clearAll: []
  unclearAll: []
  toggle: [pick: BossPick]
  loot: [clear: BossClear]
  save: [bosses: BossPick[]]
  copy: [to: string, bosses: BossPick[]]
  close: []
}>()

// 주간은 12자리를 늘 그려 두고 결정석 큰 보스부터 채운다. 월간은 오른쪽 큰 칸
const priceOf = (b: BossPick) => crystalPrice(b.bossId, b.difficulty, b.party) ?? 0
const weekly = computed(() => props.row.bosses.filter(b => b.boss.cycle === 'weekly').sort((a, b) => priceOf(b) - priceOf(a)))
const monthly = computed(() => props.row.bosses.filter(b => b.boss.cycle === 'monthly'))
const empties = computed(() => Math.max(0, WEEKLY_BOSS_LIMIT - weekly.value.length))
</script>

<template>
  <li
    class="row"
    :class="{ open, dragging }"
    @dragover.prevent="emit('dragOver')"
    @drop.prevent="emit('dragDrop')"
  >
    <div class="who">
      <button
        v-if="characters > 1"
        type="button"
        class="grip"
        :class="{ off: !editable }"
        :draggable="editable"
        :tabindex="editable ? 0 : -1"
        title="끌어서 순서 바꾸기 · 위아래 화살표로도 옮겨요"
        :aria-label="`${row.character.name} 순서 바꾸기 (위아래 화살표)`"
        @dragstart="emit('dragStart', $event)"
        @dragend="emit('dragEnd')"
        @keydown.up.prevent="emit('move', -1, $event)"
        @keydown.down.prevent="emit('move', 1, $event)"
      >⠿</button>
      <!-- 터치 화면은 끌기가 안 되므로 위아래 버튼으로 옮긴다 -->
      <span v-if="characters > 1" class="nudge" :class="{ off: !editable }">
        <button type="button" :aria-label="`${row.character.name} 위로`" :disabled="first" @click="emit('move', -1, $event)">▲</button>
        <button type="button" :aria-label="`${row.character.name} 아래로`" :disabled="last" @click="emit('move', 1, $event)">▼</button>
      </span>
      <div class="who-body">
        <button
          type="button"
          class="who-main"
          :aria-expanded="open"
          :disabled="!editable"
          :title="editable ? `${row.character.name}의 보스 세팅 ${open ? '접기' : '열기'}` : '지난 주 세팅이에요 · 세팅은 이번 주에서 바꿔요'"
          @click="emit('toggleSetup')"
        >
          <CharacterThumb v-if="row.character.imageUrl" :src="row.character.imageUrl" :height="58" crop="head" class="face" />
          <span class="who-text">
            <b class="ellipsis">{{ row.character.name }} <span class="caret" :class="{ off: !editable }" aria-hidden="true">▾</span></b>
            <small class="ellipsis">{{ row.character.level ? `${row.character.job} · Lv.${row.character.level}` : '보스 표에서 뺀 캐릭터' }}</small>
          </span>
        </button>
        <!-- 같은 자리에서 전부 잡음 ↔ 다 잡음이 바뀐다. 쓸 수 없을 땐 숨기기만 해서 자리가 그대로다 -->
        <div class="acts">
          <span v-if="row.complete" class="act done">✓ 다 잡음</span>
          <button v-else type="button" class="act strong" :class="{ off: !row.weeklyTotal }" :tabindex="row.weeklyTotal ? 0 : -1" :title="`${row.character.name}의 남은 주간 보스 ${row.weeklyTotal - row.weeklyDone}개를 한 번에 체크`" @click="emit('clearAll')">전부 잡음</button>
          <span class="sep" aria-hidden="true" />
          <button type="button" class="act" :class="{ off: !row.weeklyDone }" :tabindex="row.weeklyDone ? 0 : -1" :title="`${row.character.name}의 이번 주 주간 보스 체크 ${row.weeklyDone}개를 한 번에 풀기`" @click="emit('unclearAll')">취소</button>
          <button type="button" class="act danger" :class="{ off: !editable }" :tabindex="editable ? 0 : -1" :title="`${row.character.name}을(를) 보스 표에서 빼기`" @click="emit('remove')">빼기</button>
        </div>
      </div>
    </div>
    <div class="weekly">
      <LedgerBossChip
        v-for="b in weekly"
        :key="b.bossId"
        :pick="b"
        :busy="inflight.has(`${row.character.ocid}:${b.bossId}`)"
        @toggle="emit('toggle', b)"
        @loot="emit('loot', $event)"
      />
      <template v-if="row.bosses.length || open || !editable">
        <span v-for="n in empties" :key="`empty-${n}`" class="slot" aria-hidden="true" />
      </template>
      <button v-else type="button" class="hint" @click="emit('toggleSetup')">보스를 아직 안 골랐어요 · 눌러서 고르기</button>
    </div>
    <div class="monthly">
      <LedgerBossChip
        v-for="b in monthly"
        :key="b.bossId"
        :pick="b"
        big
        :busy="inflight.has(`${row.character.ocid}:${b.bossId}`)"
        @toggle="emit('toggle', b)"
        @loot="emit('loot', $event)"
      />
      <span v-if="!monthly.length" class="slot big" aria-hidden="true" />
    </div>
    <div class="total">
      <b>{{ formatShortNumber(row.crystal) }}</b>
      <small><span :class="{ full: row.weeklyDone >= WEEKLY_BOSS_LIMIT }">{{ row.weeklyDone }}/{{ row.weeklyTotal }}</span> 잡음</small>
      <small :class="{ off: !row.loot }">물욕 {{ formatShortNumber(row.loot) }}</small>
    </div>
    <LedgerBossSetup
      v-if="open"
      class="setup"
      :character="row.character"
      :others="others"
      @save="emit('save', $event)"
      @copy="(to, bosses) => emit('copy', to, bosses)"
      @close="emit('close')"
    />
  </li>
</template>

<style scoped>
.row {
  display: grid;
  grid-template-columns: var(--boss-cols);
  align-items: center;
  gap: var(--boss-gap);
  padding: 12px 0;
  border-top: 1px solid var(--panel-line);
}
.row.dragging {
  opacity: 0.5;
}
.who {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
/* 얼굴·이름과 다 잡음 줄을 캐릭터 칸 가운데에 맞춘다 */
.who-body {
  display: grid;
  flex: 1;
  justify-items: center;
  gap: 10px;
  min-width: 0;
}
.grip {
  flex: none;
  margin-left: -6px;
  padding: 6px 2px;
  background: none;
  border: 0;
  border-radius: 4px;
  color: var(--faint);
  font-family: inherit;
  font-size: 15px;
  line-height: 1;
  cursor: grab;
  opacity: 0;
  transition: opacity var(--fast) ease;
}
.row:hover .grip,
.grip:focus-visible {
  opacity: 1;
}
.who-main {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  margin: -4px;
  padding: 4px;
  background: none;
  border: 0;
  border-radius: 8px;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: background var(--fast) ease;
}
.who-main:disabled {
  cursor: default;
}
.who-main:hover:not(:disabled),
.row.open .who-main {
  background: var(--win);
}
.face {
  flex: none;
  width: 58px;
  background: var(--win);
  border-radius: 10px;
}
.who-text {
  display: grid;
  min-width: 0;
  line-height: 1.3;
}
.who-text b {
  font-family: var(--f-title);
  font-size: 17px;
}
.who-text small {
  color: var(--sub);
  font-size: 12.5px;
}
.caret {
  display: inline-block;
  color: var(--faint);
  font-size: 11px;
  transition: transform var(--fast) var(--ease-out);
}
.row.open .caret {
  transform: rotate(180deg);
}
.acts {
  display: flex;
  align-items: center;
  justify-content: center;
}
/* 다 잡음(또는 전부 잡음) | 취소 · 빼기 */
.sep {
  width: 1px;
  height: 10px;
  margin: 0 8px 0 2px;
  background: var(--panel-line);
}
.acts .act + .act {
  margin-left: 8px;
}
.act.danger:hover {
  color: var(--loss);
}
.act {
  padding: 0;
  background: none;
  border: 0;
  color: var(--faint);
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  transition: color var(--fast) ease;
}
.act:hover {
  color: var(--text);
}
.act.strong {
  color: var(--gold);
}
/* 전부 잡음과 다 잡음이 같은 너비 자리를 쓴다 */
.act.strong,
.act.done {
  min-width: 58px;
  text-align: left;
}
.act.done {
  color: var(--gold);
  font-weight: 700;
  cursor: default;
}
.weekly {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 8px 10px;
}
.slot {
  height: 70px;
  border: 1px dashed var(--panel-line);
  border-radius: 9px;
  opacity: 0.6;
}
.slot.big {
  height: 148px;
}
.hint {
  grid-column: 1 / -1;
  height: 148px;
  background: none;
  border: 1px dashed var(--tip-line);
  border-radius: 9px;
  color: var(--sub);
  font: inherit;
  font-size: 13px;
  cursor: pointer;
}
.hint:hover {
  border-color: var(--gold);
  color: var(--text);
}
.monthly {
  display: grid;
  gap: 8px;
}
.total {
  display: grid;
  justify-items: end;
  text-align: right;
}
.total b {
  font-family: var(--f-title);
  font-size: 17px;
  letter-spacing: -0.02em;
}
.total small {
  color: var(--sub);
  font-size: 12px;
  white-space: nowrap;
}
.full {
  color: var(--gold);
  font-weight: 700;
}
.setup {
  grid-column: 1 / -1;
}
/* 쓸 수 없는 버튼·표시도 자리는 남긴다 */
.off {
  visibility: hidden;
}
.nudge {
  display: none;
}
@media (pointer: coarse) {
  .grip {
    display: none;
  }
  .nudge {
    display: grid;
    flex: none;
    gap: 4px;
  }
  .nudge button {
    width: 28px;
    height: 26px;
    padding: 0;
    background: var(--win);
    border: 1px solid var(--panel-line);
    border-radius: 6px;
    color: var(--sub);
    font-size: 11px;
    cursor: pointer;
  }
  .nudge button:disabled {
    opacity: 0.3;
    cursor: default;
  }
}
@media (max-width: 1100px) {
  .row {
    grid-template-columns: minmax(0, 1fr) auto;
  }
  .weekly {
    grid-column: 1 / -1;
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
  .monthly {
    grid-column: 1;
  }
  .slot.big,
  .monthly :deep(.big) {
    height: 70px;
  }
}
@media (max-width: 640px) {
  .weekly {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
