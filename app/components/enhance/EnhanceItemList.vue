<script setup lang="ts">
import type { EnhanceItem } from '#shared/types'
import { enhanceItemKey } from '~/composables/useEnhanceRecords'

const props = defineProps<{ items: EnhanceItem[], quiet: EnhanceItem[], selected: string | null, quietLabel: string, empty: string }>()
const emit = defineEmits<{ select: [key: string] }>()
defineSlots<{
  head: () => unknown
  count: (props: { item: EnhanceItem, quiet: boolean }) => unknown
  sub?: (props: { item: EnhanceItem }) => unknown
}>()
const showQuiet = ref(false)
// 기록 있는 장비 묶음, 그 아래 펼쳐 보는 기록 없는 장비 묶음
const groups = computed(() => [{ quiet: false, list: props.items }, ...(props.quiet.length ? [{ quiet: true, list: props.quiet }] : [])])
</script>

<template>
  <div class="list">
    <div class="list-head"><slot name="head" /></div>
    <div class="scroll">
      <template v-for="group in groups" :key="group.quiet ? 'quiet' : 'main'">
        <button v-if="group.quiet" type="button" class="more" :aria-expanded="showQuiet" @click="showQuiet = !showQuiet">
          {{ quietLabel }} {{ quiet.length }}개 {{ showQuiet ? '▴' : '▾' }}
        </button>
        <ul v-if="!group.quiet || showQuiet" :class="{ quiet: group.quiet }">
          <li v-for="i in group.list" :key="enhanceItemKey(i)">
            <button type="button" class="row" :class="{ on: enhanceItemKey(i) === selected }" :aria-pressed="enhanceItemKey(i) === selected" @click="emit('select', enhanceItemKey(i))">
              <img v-if="i.icon" :src="i.icon" alt=""><span v-else class="no-icon" aria-hidden="true" />
              <span class="name"><b class="ellipsis">{{ i.name }}</b><small><span v-if="!i.worn" class="unworn">안 낌</span>{{ i.slot }}<slot v-if="!group.quiet" name="sub" :item="i" /></small></span>
              <span class="count"><slot name="count" :item="i" :quiet="group.quiet" /></span>
            </button>
          </li>
          <li v-if="!group.quiet && !items.length" class="muted none">{{ empty }}</li>
        </ul>
      </template>
    </div>
  </div>
</template>

<style scoped>
.list {
  --side: var(--gold);
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
}
.list-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 36px;
  padding: 0 10px 8px 0;
  color: var(--sub);
  font-size: 12px;
}
/* 막대가 오른쪽 숫자에 붙지 않게 여백을 두고, 머리글도 같은 만큼 들여 세로줄을 맞춘다 */
.scroll {
  min-height: 0;
  padding-right: 10px;
  overflow-y: auto;
}
ul {
  margin: 0;
  padding: 0;
  list-style: none;
}
.row {
  display: grid;
  grid-template-columns: 30px minmax(0, 1fr) auto;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 9px 10px 9px 8px;
  background: none;
  border: 0;
  border-radius: 8px;
  color: var(--text);
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: background var(--fast) ease;
}
.row:hover {
  background: var(--win);
}
.row.on {
  background: color-mix(in srgb, var(--side) 12%, transparent);
  box-shadow: inset 2px 0 0 var(--side);
}
.row img {
  width: 30px;
  height: 30px;
  object-fit: contain;
  image-rendering: pixelated;
}
/* 아이콘을 모르는 안 낀 장비는 같은 크기의 빈 칸 */
.no-icon {
  width: 30px;
  height: 30px;
  background: none;
  border: 1px dashed var(--panel-line);
  border-radius: 6px;
}
.name {
  display: grid;
  min-width: 0;
  line-height: 1.3;
}
.name b {
  font-family: var(--f-title);
  font-size: 13.5px;
}
.name small {
  overflow: hidden;
  color: var(--sub);
  font-size: 11.5px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.count {
  display: grid;
  justify-items: end;
  gap: 2px;
  line-height: 1.3;
  font-variant-numeric: tabular-nums;
}
.unworn {
  margin-right: 4px;
  color: var(--faint);
  font-size: 11px;
}
.unworn::after {
  content: " ·";
}
.quiet .row {
  opacity: 0.6;
}
.more {
  min-height: 40px;
  padding: 8px;
  background: none;
  border: 0;
  color: var(--sub);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
}
.none {
  padding: 20px 12px;
  font-size: 13px;
  text-align: center;
}
/* 위아래로 쌓이는 좁은 화면에선 목록이 상세를 너무 밀어내지 않게 높이를 묶고 안에서 넘긴다 */
@media (max-width: 900px) {
  .list {
    max-height: min(420px, 55vh);
  }
}
</style>
