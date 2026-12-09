<script setup lang="ts">
import type { ItemPurchase } from '#shared/types'

// 조각·심볼처럼 여러 번 나눠 사는 줄의 구매 내역. 가계부에는 합계가 아니라 건마다 그 날짜로 들어간다
const props = defineProps<{ name: string, entries: ItemPurchase[] }>()
const emit = defineEmits<{ save: [entries: ItemPurchase[]] }>()

const open = ref(false)
const uid = useId()
const today = kstToday()
const date = ref(today)
const amount = ref<number | null>(null)
const hint = ref('')
const total = computed(() => props.entries.reduce((sum, e) => sum + e.amount, 0))

function add() {
  if (!amount.value) {
    hint.value = '금액을 만 단위로 적어 주세요.'
    return
  }
  hint.value = ''
  emit('save', [...props.entries, { date: date.value || today, amount: amount.value }].sort((a, b) => a.date.localeCompare(b.date)))
  amount.value = null
}
const { ask } = useConfirm()
async function remove(index: number) {
  const item = props.entries[index]!
  if (!await ask({ title: '내역 지우기', name: `${props.name} 구매 내역`, detail: formatDay(item.date), amount: -item.amount, note: '지우면 가계부에서도 이 금액이 빠져요.' })) return
  emit('save', props.entries.filter((_, i) => i !== index))
}
</script>

<template>
  <div class="entries">
    <button type="button" class="total" :class="{ blank: !total }" :aria-label="`${name} 구매 내역 열기`" @click="open = true">
      {{ total ? formatEok(total) : '-' }}
    </button>
    <div class="sub-line">
      <button type="button" class="count" :class="{ none: !entries.length }" @click="open = true">{{ entries.length ? `${entries.length}건` : '+ 내역' }}</button>
    </div>

    <AppModal v-model="open" :title="`${name} 구매 내역`" :width="460">
      <p class="muted small">살 때마다 한 건씩 적어요. 가계부에는 건마다 그 날짜로 들어가요.</p>
      <ol v-if="entries.length" class="list">
        <li v-for="(e, i) in entries" :key="`${e.date}-${i}`">
          <span class="date">{{ formatDay(e.date) }}</span>
          <b>{{ formatKoreanNumber(e.amount) }}</b>
          <button type="button" class="icon-btn" :aria-label="`${formatDay(e.date)} 내역 지우기`" @click="remove(i)">×</button>
        </li>
      </ol>
      <p v-else class="muted small">아직 적은 내역이 없어요.</p>

      <form class="add" novalidate @submit.prevent="add">
        <div class="add-date">
          <span class="add-label">날짜</span>
          <DatePicker v-model="date" :max="today" field />
        </div>
        <MesoInput :id="uid" v-model="amount" label="금액" @update:model-value="hint = ''" />
        <button class="btn compact add-btn">+ 추가</button>
      </form>
      <!-- 금액 없이 누르면 같은 자리에 안내가 떠서 아래가 밀리지 않는다 -->
      <p class="hint-line" role="status">{{ hint || ' ' }}</p>
      <p class="sum">합계 <b>{{ formatKoreanNumber(total) }}</b></p>
    </AppModal>
  </div>
</template>

<style scoped>
.entries {
  display: grid;
  padding: 3px 0;
}
.total {
  display: block;
  width: 100%;
  height: 32px;
  padding: 0 9px;
  background: transparent;
  border: 1px solid transparent;
  border-radius: 5px;
  color: inherit;
  font: inherit;
  font-variant-numeric: tabular-nums;
  text-align: right;
  cursor: pointer;
}
.total:hover {
  background: var(--bar);
  border-color: var(--panel-line);
}
.total.blank {
  color: var(--panel-line);
}
.sub-line {
  display: flex;
  justify-content: flex-end;
  gap: 6px;
  min-height: 15px;
  padding: 0 9px;
  font-size: 11px;
  line-height: 15px;
}
/* 아직 내역이 없는 칸의 "+ 내역"은 늘 보이되 금액 칸보다 한 단계 옅게 */
.count {
  padding: 0;
  background: none;
  border: 0;
  color: var(--sub);
  font: inherit;
  cursor: pointer;
}
.count:hover {
  text-decoration: underline;
}
.count.none {
  color: var(--faint);
}
.small {
  margin: 0;
}
.list {
  display: grid;
  gap: 4px;
  max-height: 300px;
  margin: 0;
  padding: 0;
  overflow-y: auto;
  list-style: none;
  padding-right: max(10px, 0);
}
.list li {
  display: grid;
  grid-template-columns: minmax(64px, auto) minmax(0, 1fr) 36px;
  align-items: center;
  gap: 10px;
  padding: 4px 4px 4px 10px;
  background: color-mix(in srgb, var(--tint) 3%, transparent);
  border-radius: 8px;
  font-variant-numeric: tabular-nums;
}
.date {
  color: var(--sub);
  font-size: 13px;
}
.list b {
  color: var(--gold);
  font-family: var(--f-title);
  font-weight: 400;
}
.icon-btn {
  justify-self: end;
  width: 36px;
  height: 36px;
  padding: 0;
  background: none;
  border: 0;
  border-radius: 6px;
  color: var(--sub);
  font-size: 16px;
  cursor: pointer;
}
.icon-btn:hover {
  color: var(--loss);
}
/* 날짜·금액은 이름 줄과 안내 줄까지 같은 높이라, 버튼은 입력칸 줄에 맞춰 내린다 */
.add {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto;
  align-items: start;
  gap: 8px;
}
.add-date {
  display: grid;
  gap: 3px;
  min-width: 0;
}
.add-date :deep(.trigger) {
  min-height: 44px;
}
.add-label {
  color: var(--sub);
  font-size: 13px;
}
.add-btn {
  min-height: 44px;
  margin-top: calc(13px * 1.65 + 3px);
}
.hint-line {
  min-height: 18px;
  margin: -6px 0 0;
  color: var(--loss);
  font-size: 12.5px;
  line-height: 18px;
}
.sum {
  margin: 0;
  color: var(--sub);
  font-size: 13px;
  text-align: right;
}
.sum b {
  color: var(--gold);
  font-family: var(--f-title);
  font-size: 17px;
  font-weight: 400;
}
@media (max-width: 480px) {
  .add {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  }
  .add-btn {
    grid-column: 1 / -1;
    margin-top: 0;
  }
}
</style>
