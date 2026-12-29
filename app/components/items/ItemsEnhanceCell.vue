<script setup lang="ts">
import type { ItemCopy, ItemPurchase } from '#shared/types'
import { ENHANCE_RECORD_FROM } from '#shared/calc/items'

// 스타포스·잠재 칸. 기록대로(기본): 강화 기록으로 센 값을 쓰고, 스타포스는 터져서 쓴 노작 값만 적는다. 직접 입력: 쓴 총금액을 날짜별로 적는다
const props = defineProps<{
  kind: 'starforce' | 'potential'
  name: string
  icon: string | null
  entries: ItemPurchase[]
  manual: boolean
  // 강화 기록으로 셀 수 있는 줄인지(캐릭터 연결 + 같은 이름 줄이 하나)
  recordable: boolean
  referenceDays: ItemPurchase[]
  copies: ItemCopy[]
  ocid: string | null
}>()
const emit = defineEmits<{ saveEntries: [entries: ItemPurchase[]], saveCopies: [copies: ItemCopy[]], setManual: [manual: boolean] }>()

const label = computed(() => (props.kind === 'starforce' ? '스타포스' : '잠재'))
// 잠재는 공식 비용표대로라 그대로 쓰고, 스타포스는 MVP 할인·복구 메소를 넣어 센 추정값이다
const recordNote = computed(() => (props.kind === 'starforce' ? 'MVP 할인과 복구 비용까지 넣어 셌어요' : '공식 재설정 비용표로 셌어요'))
const open = ref(false)
const uid = useId()
const today = kstToday()
const byRecord = computed(() => !props.manual && props.recordable)
const total = computed(() => props.entries.reduce((sum, e) => sum + e.amount, 0))

// 기록대로는 이날부터 센다. 그 전에 적어 둔 내역은 그대로 두고 따로 보여 준다
const before = computed(() => props.entries.filter(e => e.date < ENHANCE_RECORD_FROM))
const shownCopies = computed(() => props.copies.filter(c => c.date >= ENHANCE_RECORD_FROM))

// 노작 값은 다 적은 뒤 한 번에 저장한다. 창을 열 때마다 저장된 값으로 되돌린다
const draft = ref<Record<string, number | null>>({})
// 저장한 칸은 입력칸을 닫아 두고, 「고치기」를 누른 칸만 다시 연다
const editing = ref(new Set<string>())
watch([open, shownCopies], () => {
  draft.value = Object.fromEntries(shownCopies.value.map(c => [c.key, c.price]))
  editing.value = new Set()
}, { immediate: true })
const isInput = (c: ItemCopy) => !c.price || editing.value.has(c.key)
const hasInputs = computed(() => shownCopies.value.some(isInput))
function edit(key: string) {
  editing.value = new Set([...editing.value, key])
}
const draftOf = (key: string) => draft.value[key] ?? 0
const setCopy = (key: string, input: string) => {
  draft.value = { ...draft.value, [key]: manTextToMeso(input) }
}
const copiesDirty = computed(() => shownCopies.value.some(c => (draft.value[c.key] || null) !== c.price))
// 표 칸은 저장된 값으로, 창 안에서는 적고 있는 값으로 센다
const unpriced = computed(() => shownCopies.value.filter(c => !c.price).length)
const missing = computed(() => shownCopies.value.filter(c => !draftOf(c.key)).length)
// 기록 첫날 전 노작 값은 손대지 않고 그대로 보낸다
function saveCopiesIfDirty() {
  if (copiesDirty.value) saveCopies()
}
function saveCopies() {
  emit('saveCopies', props.copies.map(c => (c.date >= ENHANCE_RECORD_FROM ? { ...c, price: draft.value[c.key] || null } : c)))
}

// 날짜별로 강화 비용(기록)과 노작 값을 나눠 보여 준다. 아직 저장 안 한 노작 값도 바로 반영한다
const days = computed(() => props.referenceDays.filter(d => d.date >= ENHANCE_RECORD_FROM).map((d) => {
  const saved = shownCopies.value.reduce((n, c) => n + (c.date === d.date ? c.price ?? 0 : 0), 0)
  const copy = shownCopies.value.reduce((n, c) => n + (c.date === d.date ? draftOf(c.key) : 0), 0)
  const cost = Math.round(d.amount) - saved
  return { date: d.date, cost, copy, sum: cost + copy }
}))
const sums = computed(() => days.value.reduce((s, d) => ({ cost: s.cost + d.cost, copy: s.copy + d.copy, sum: s.sum + d.sum }), { cost: 0, copy: 0, sum: 0 }))
const beforeSum = computed(() => before.value.reduce((n, e) => n + e.amount, 0))
// 맨 위 합계. 기록대로면 아직 저장 안 한 노작 값까지 넣어 바로 보여 준다
const shownTotal = computed(() => (byRecord.value ? beforeSum.value + sums.value.sum : total.value))
// 기록대로일 때 날짜순 한 줄: 오늘 전엔 적어 둔 값, 그 뒤로는 기록 값(+노작)
const timeline = computed(() => [
  ...before.value.map(e => ({ date: e.date, kind: 'kept' as const, amount: e.amount, cost: e.amount, copy: 0 })),
  ...days.value.map(d => ({ date: d.date, kind: 'record' as const, amount: d.sum, cost: d.cost, copy: d.copy })),
].sort((a, b) => b.date.localeCompare(a.date)))

// 같은 이름 줄: 참고 기록을 이 줄 내역으로 바로 넣는다. 넣은 날은 다른 줄 참고에서 빠진다
const enteredDates = computed(() => new Set(props.entries.map(e => e.date)))
function take(day: ItemPurchase) {
  emit('saveEntries', sorted([...props.entries, { date: day.date, amount: Math.round(day.amount) }]))
}

const referenceTotal = computed(() => Math.round(props.referenceDays.reduce((n, d) => n + d.amount, 0)))

// 직접 입력
const date = ref(today)
const amount = ref<number | null>(null)
const hint = ref('')
const sorted = (list: ItemPurchase[]) => [...list].sort((a, b) => a.date.localeCompare(b.date))
function add() {
  if (!amount.value) {
    hint.value = '쓴 금액을 만 단위로 적어 주세요.'
    return
  }
  hint.value = ''
  emit('saveEntries', sorted([...props.entries, { date: date.value || today, amount: amount.value }]))
  amount.value = null
}
const { ask } = useConfirm()
async function remove(index: number) {
  const item = props.entries[index]!
  if (!await ask({ title: '내역 지우기', name: `${props.name} ${label.value} 내역`, detail: formatDay(item.date), amount: -item.amount, note: '지우면 가계부에서도 이 금액이 빠져요.' })) return
  emit('saveEntries', props.entries.filter((_, i) => i !== index))
}
// 기록대로 돌아가면 직접 적은 내역이 기록 값으로 바뀌므로 한 번 묻는다
async function useRecord() {
  if (props.entries.length && !await ask({
    title: '기록대로 돌아가기',
    name: `${props.name} ${label.value}`,
    detail: `직접 적은 ${props.entries.length}건 · ${formatKoreanNumber(total.value)}`,
    note: `직접 적은 내역이 강화 기록으로 센 값${props.kind === 'starforce' ? '과 노작 값' : ''}으로 바뀌어요. 예전에 적어 둔 내역은 그대로예요.`,
    action: '바꾸기',
  })) return
  emit('setManual', false)
}

// 날짜 옆에 오늘이면 「오늘」을 붙인다
const dayText = (date: string) => (date === today ? '오늘' : formatDay(date))

const reviewLink = (day: string) => (props.ocid ? { path: '/review', query: { ocid: props.ocid, date: day } } : null)
</script>

<template>
  <div class="cell">
    <button type="button" class="total" :class="{ blank: !total }" :aria-label="`${name} ${label} 열기`" @click="open = true">
      {{ total ? formatEok(total) : '-' }}
    </button>
    <div class="sub-line">
      <button v-if="byRecord && unpriced" type="button" class="tag warn" @click="open = true">노작 {{ unpriced }}개 남음</button>
      <button v-else-if="byRecord" type="button" class="tag" @click="open = true">기록</button>
      <button v-else type="button" class="tag" :class="{ none: !entries.length }" @click="open = true">{{ entries.length ? `직접 ${entries.length}건` : '+ 입력' }}</button>
    </div>

    <AppModal v-model="open" :title="`${name} ${label}`" :width="500">
      <!-- 맨 위: 이 장비에 쓴 메소와 지금 방식 -->
      <div class="hero">
        <span class="hero-icon"><img v-if="icon" :src="icon" alt=""><b v-else>{{ kind === 'starforce' ? '★' : '◆' }}</b></span>
        <span class="hero-main">
          <small>{{ label }}에 쓴 메소</small>
          <b>{{ formatKoreanNumber(shownTotal) }}</b>
        </span>
        <span class="mode" :class="{ manual: !byRecord }">{{ byRecord ? '기록대로' : '직접 입력' }}</span>
        <div v-if="byRecord && (sums.cost || sums.copy || beforeSum)" class="parts">
          <span v-if="beforeSum"><i class="kept" />예전에 적은 값 {{ formatKoreanNumber(beforeSum) }}</span>
          <span v-if="sums.cost"><i class="rec" />기록 {{ formatKoreanNumber(sums.cost) }}</span>
          <span v-if="sums.copy"><i class="cp" />노작 {{ formatKoreanNumber(sums.copy) }}</span>
        </div>
      </div>

      <!-- 기록대로 -->
      <template v-if="byRecord">
        <section v-if="shownCopies.length" class="block copies-block">
          <header>
            <b>터져서 쓴 노작 {{ shownCopies.length }}개</b>
            <span class="state" :class="{ done: !missing }">{{ missing ? `${missing}개 남음` : '✓ 다 적음' }}</span>
          </header>
          <ol class="copies">
            <li v-for="(c, i) in shownCopies" :key="c.key" :class="{ done: !isInput(c) }">
              <span class="no">{{ isInput(c) ? i + 1 : '✓' }}</span>
              <span class="what">
                <b>{{ c.star }}성 파괴</b>
                <small>{{ dayText(c.date) }} · {{ c.to }}성으로 복구</small>
              </span>
              <template v-if="isInput(c)">
                <span class="read">{{ draftOf(c.key) ? formatKoreanNumber(draftOf(c.key)) : '' }}</span>
                <label class="money" :class="{ filled: draftOf(c.key) }">
                  <input :value="mesoToManText(draft[c.key] ?? null)" inputmode="numeric" autocomplete="off" placeholder="0" :aria-label="`${formatDay(c.date)} ${c.star}성 파괴 노작 값`" @input="setCopy(c.key, ($event.target as HTMLInputElement).value)" @keydown.enter.prevent="saveCopiesIfDirty">
                  <span class="unit">만</span>
                </label>
              </template>
              <template v-else>
                <b class="paid">{{ formatKoreanNumber(c.price!) }}</b>
                <button type="button" class="fix" :aria-label="`${formatDay(c.date)} ${c.star}성 파괴 노작 값 고치기`" @click="edit(c.key)">고치기</button>
              </template>
            </li>
          </ol>
          <button v-if="hasInputs" type="button" class="save" :disabled="!copiesDirty" @click="saveCopies">노작 값 저장</button>
        </section>

        <section class="block">
          <header><b>날짜별</b><small class="muted">{{ recordNote }}</small></header>
          <ol v-if="timeline.length" class="timeline">
            <li v-for="t in timeline" :key="`${t.kind}-${t.date}`" :class="t.kind">
              <span class="date" :class="{ today: t.date === today }">{{ dayText(t.date) }}</span>
              <span class="kind">{{ t.kind === 'kept' ? '예전' : '기록' }}</span>
              <span class="detail">
                <template v-if="t.kind === 'record' && t.copy">강화 {{ formatShortNumber(t.cost) }} <em>+ 노작 {{ formatShortNumber(t.copy) }}</em></template>
              </span>
              <b class="num">{{ formatKoreanNumber(t.amount) }}</b>
              <NuxtLink v-if="reviewLink(t.date)" :to="reviewLink(t.date)!" class="go" :aria-label="`${formatDay(t.date)} 강화 결산`" @click="open = false">→</NuxtLink>
              <span v-else />
            </li>
          </ol>
          <div v-else class="empty-state">
            <b>★</b>
            <p>이제부터 {{ kind === 'starforce' ? '강화하면' : '재설정하면' }} 그날 쓴 메소가 여기 저절로 채워져요.<template v-if="kind === 'starforce'"><br>강화하다 터지면 노작 값을 적는 칸도 생겨요.</template></p>
          </div>
        </section>
      </template>

      <!-- 직접 입력 -->
      <template v-else>
        <p v-if="!recordable" class="muted small intro">{{ ocid ? '같은 이름 장비가 여러 줄이라 어느 줄에 쓴 건지 알 수 없어요. 이 장비에 쓴 날만 「이 줄에 넣기」를 눌러 주세요. 넣은 날은 다른 줄에서 사라져요.' : '캐릭터를 연결하지 않은 시트라 강화 기록을 볼 수 없어요. 쓴 금액을 직접 적어 주세요.' }}</p>
        <!-- 같은 이름 장비 전체로 쓴 값(참고). 줄에 저절로 채우진 않는다 -->
        <section v-if="!recordable && referenceDays.length" class="block">
          <header><b>강화 기록으로 센 값</b><small class="muted">다른 줄에 넣은 날은 빼고{{ kind === 'starforce' ? ' · 노작 값 빼고' : '' }}</small></header>
          <p class="ref-total">{{ formatKoreanNumber(referenceTotal) }}</p>
          <ol class="timeline">
            <li v-for="d in [...referenceDays].reverse()" :key="d.date" class="record">
              <span class="date" :class="{ today: d.date === today }">{{ dayText(d.date) }}</span>
              <span class="kind">기록</span>
              <span class="detail">
                <span v-if="enteredDates.has(d.date)" class="taken">✓ 이 줄에 적음</span>
                <button v-else type="button" class="take" :aria-label="`${formatDay(d.date)} 기록을 이 줄에 넣기`" @click="take(d)">이 줄에 넣기</button>
              </span>
              <b class="num">{{ formatKoreanNumber(Math.round(d.amount)) }}</b>
              <NuxtLink v-if="reviewLink(d.date)" :to="reviewLink(d.date)!" class="go" :aria-label="`${formatDay(d.date)} 강화 결산`" @click="open = false">→</NuxtLink>
              <span v-else />
            </li>
          </ol>
        </section>
        <section class="block">
          <header><b>날짜별 쓴 총금액</b><small class="muted">{{ entries.length }}건</small></header>
          <ol v-if="entries.length" class="timeline">
            <li v-for="(e, i) in entries" :key="`${e.date}-${i}`" class="manual">
              <span class="date">{{ formatDay(e.date) }}</span>
              <span class="kind">직접</span>
              <span class="detail" />
              <b class="num">{{ formatKoreanNumber(e.amount) }}</b>
              <button type="button" class="icon-btn" :aria-label="`${formatDay(e.date)} 내역 지우기`" @click="remove(i)">×</button>
            </li>
          </ol>
          <p v-else class="muted small none-line">아직 적은 내역이 없어요.</p>
          <form class="add" novalidate @submit.prevent="add">
            <div class="add-date">
              <span class="add-label">날짜</span>
              <DatePicker v-model="date" :max="today" field />
            </div>
            <MesoInput :id="uid" v-model="amount" label="쓴 총금액" @update:model-value="hint = ''" />
            <button class="btn compact add-btn">+ 추가</button>
          </form>
          <p class="hint-line" role="status">{{ hint || ' ' }}</p>
        </section>
      </template>

      <footer v-if="recordable" class="switch">
        <span class="muted small">{{ byRecord ? '쓴 금액을 직접 적고 싶다면' : '강화 기록으로 다시 채우고 싶다면' }}</span>
        <button v-if="byRecord" type="button" class="switch-btn" @click="emit('setManual', true)"><span aria-hidden="true">✎</span>직접 입력하기</button>
        <button v-else type="button" class="switch-btn back" @click="useRecord"><span aria-hidden="true">↺</span>기록대로 돌아가기</button>
      </footer>
    </AppModal>
  </div>
</template>

<style scoped>
.cell {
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
  min-height: 15px;
  padding: 0 9px;
  font-size: 11px;
  line-height: 15px;
}
.tag {
  padding: 0;
  background: none;
  border: 0;
  color: var(--sub);
  font: inherit;
  cursor: pointer;
}
.tag.warn {
  color: var(--gold);
}
.tag.none {
  color: var(--faint);
}
.tag:hover {
  text-decoration: underline;
}

.hero {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 4px 12px;
  padding: 12px 14px;
  background: linear-gradient(180deg, color-mix(in srgb, var(--gold) 12%, var(--panel)), var(--panel));
  border: 1px solid var(--panel-line);
  border-radius: 12px;
}
.hero-icon {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  background: var(--bar);
  border: 1px solid var(--panel-line);
  border-radius: 10px;
}
.hero-icon img {
  width: 34px;
  height: 34px;
  object-fit: contain;
  image-rendering: pixelated;
}
.hero-icon b {
  color: var(--gold);
  font-size: 20px;
}
.hero-main {
  display: grid;
  min-width: 0;
}
.hero-main small {
  color: var(--sub);
  font-size: 12px;
}
.hero-main b {
  overflow: hidden;
  color: var(--gold);
  font-family: var(--f-title);
  font-size: 24px;
  font-weight: 400;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.mode {
  align-self: start;
  padding: 2px 10px;
  background: color-mix(in srgb, var(--api) 14%, transparent);
  border: 1px solid color-mix(in srgb, var(--api) 45%, transparent);
  border-radius: 999px;
  color: var(--api);
  font-size: 12px;
  white-space: nowrap;
}
.mode.manual {
  background: color-mix(in srgb, var(--calc) 14%, transparent);
  border-color: color-mix(in srgb, var(--calc) 45%, transparent);
  color: var(--calc);
}
.parts {
  display: flex;
  flex-wrap: wrap;
  grid-column: 1 / -1;
  gap: 2px 14px;
  margin-top: 4px;
  padding-top: 8px;
  border-top: 1px dashed var(--panel-line);
  color: var(--sub);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
.parts i {
  display: inline-block;
  width: 8px;
  height: 8px;
  margin-right: 5px;
  border-radius: 2px;
}
.kept {
  background: var(--sub);
}
.rec {
  background: var(--api);
}
.cp {
  background: var(--gold);
}

.block {
  display: grid;
  gap: 8px;
  margin-top: 12px;
  padding: 10px 12px;
  background: var(--panel);
  border: 1px solid var(--panel-line);
  border-radius: 10px;
}
.copies-block {
  border-color: var(--panel-line);
}
.block header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}
.block header b {
  font-family: var(--f-title);
  font-size: 14px;
  font-weight: 400;
}
.block header small,
.small {
  font-size: 12px;
}
.ref-total {
  margin: 0;
  font-family: var(--f-title);
  font-size: 20px;
  letter-spacing: -0.02em;
}
.none-line,
.intro {
  margin: 0;
}
.intro {
  margin-top: 10px;
}
.copies,
.timeline {
  display: grid;
  gap: 4px;
  max-height: 220px;
  margin: 0;
  padding: 0;
  overflow-y: auto;
  list-style: none;
  padding-right: 10px;
}
.state {
  padding: 1px 9px;
  background: color-mix(in srgb, var(--gold) 14%, transparent);
  border-radius: 999px;
  color: var(--gold);
  font-size: 12px;
}
.state.done {
  background: color-mix(in srgb, var(--gain) 14%, transparent);
  color: var(--gain);
}
.no {
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  background: color-mix(in srgb, var(--gold) 16%, transparent);
  border-radius: 50%;
  color: var(--gold);
  font-size: 12px;
}
/* 저장한 칸: 초록 체크와 굵은 금액, 옆에 작은 고치기 */
.done .no {
  background: var(--gain);
  color: var(--on-gain);
  font-weight: 800;
}
.paid {
  font-family: var(--f-title);
  font-size: 15px;
  text-align: right;
  white-space: nowrap;
}
.fix {
  justify-self: end;
  padding: 0 6px;
  background: none;
  border: 0;
  color: var(--faint);
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.fix:hover {
  color: var(--text);
}
.save {
  justify-self: end;
  min-width: 120px;
  height: 34px;
  padding: 0 16px;
  background: linear-gradient(180deg, color-mix(in srgb, var(--gold) 92%, white), var(--gold));
  border: 0;
  border-radius: 8px;
  color: var(--on-gold);
  font: 14px var(--f-title);
  cursor: pointer;
  transition: filter var(--fast) ease, transform var(--fast) ease;
}
.save:hover:not(:disabled) {
  filter: brightness(1.06);
}
.save:active:not(:disabled) {
  transform: scale(0.98);
}
.save:disabled {
  opacity: 0.45;
  cursor: default;
}
.copies li {
  display: grid;
  grid-template-columns: 22px minmax(0, 1fr) auto auto;
  min-height: 48px;
  align-items: center;
  gap: 10px;
  padding: 3px 3px 3px 10px;
  background: var(--sunk);
  border: 1px solid transparent;
  border-radius: 9px;
}
.copies li.done {
  background: color-mix(in srgb, var(--gain) 7%, var(--sunk));
  border-color: color-mix(in srgb, var(--gain) 28%, transparent);
}
/* 입력칸 왼쪽에 지금 적은 금액을 읽기 좋게 풀어 보여 준다 */
.read {
  color: var(--gold);
  font-size: 13px;
  text-align: right;
  white-space: nowrap;
}
.copies li .money {
  width: 132px;
}
.date {
  color: var(--sub);
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}
.date.today {
  color: var(--gold);
}
.what {
  display: grid;
  min-width: 0;
  color: var(--sub);
  font-size: 13px;
  line-height: 1.35;
  white-space: nowrap;
}
.what small {
  overflow: hidden;
  color: var(--sub);
  font-size: 11.5px;
  text-overflow: ellipsis;
}
.what b {
  color: var(--loss);
  font-weight: 400;
}
.money {
  display: flex;
  align-items: stretch;
  height: 38px;
  overflow: hidden;
  background: var(--field);
  border: 1px dashed color-mix(in srgb, var(--gold) 55%, var(--panel-line));
  border-radius: 9px;
  cursor: text;
  transition: border-color var(--fast) ease, box-shadow var(--fast) ease;
}
.money.filled {
  border-style: solid;
  border-color: color-mix(in srgb, var(--gold) 55%, var(--panel-line));
}
.money:focus-within {
  border-style: solid;
  border-color: var(--gold);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--gold) 22%, transparent);
}
.money input {
  flex: 1;
  min-width: 0;
  padding: 0 8px;
  background: none;
  border: 0;
  outline: none;
  color: var(--text);
  font-family: var(--f-title);
  font-size: 16px;
  font-variant-numeric: tabular-nums;
  text-align: right;
}
.money input::placeholder {
  color: var(--faint);
}
.unit {
  display: grid;
  place-items: center;
  padding: 0 10px;
  background: color-mix(in srgb, var(--tint) 4%, transparent);
  border-left: 1px solid var(--panel-line);
  color: var(--sub);
  font-size: 12px;
}
.switch-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  padding: 0 14px;
  background: color-mix(in srgb, var(--calc) 8%, transparent);
  border: 1px solid color-mix(in srgb, var(--calc) 40%, var(--panel-line));
  border-radius: 999px;
  color: var(--text);
  font: 13px var(--f-title);
  cursor: pointer;
  transition: border-color var(--fast) ease, background var(--fast) ease;
}
.switch-btn span {
  color: var(--calc);
}
.switch-btn:hover {
  background: color-mix(in srgb, var(--calc) 16%, transparent);
  border-color: var(--calc);
}
.switch-btn.back {
  background: color-mix(in srgb, var(--api) 8%, transparent);
  border-color: color-mix(in srgb, var(--api) 40%, var(--panel-line));
}
.switch-btn.back span {
  color: var(--api);
}
.switch-btn.back:hover {
  background: color-mix(in srgb, var(--api) 16%, transparent);
  border-color: var(--api);
}
.timeline li {
  --c: var(--api);
  display: grid;
  grid-template-columns: 48px 52px minmax(0, 1fr) auto 28px;
  align-items: center;
  gap: 8px;
  min-height: 36px;
  padding: 0 4px 0 10px;
  background: var(--bar);
  border-left: 3px solid var(--c);
  border-radius: 7px;
}
.timeline li.kept {
  --c: var(--sub);
}
.timeline li.manual {
  --c: var(--calc);
}
.kind {
  justify-self: start;
  padding: 0 7px;
  background: color-mix(in srgb, var(--c) 16%, transparent);
  border-radius: 4px;
  color: var(--c);
  font-size: 11.5px;
  line-height: 18px;
  white-space: nowrap;
}
.detail {
  overflow: hidden;
  color: var(--sub);
  font-size: 12px;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.take {
  height: 24px;
  padding: 0 9px;
  background: none;
  border: 1px solid var(--panel-line);
  border-radius: 6px;
  color: var(--text);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}
.take:hover {
  border-color: var(--gold);
  color: var(--gold);
}
.taken {
  color: var(--gain);
}
.detail em {
  color: var(--gold);
  font-style: normal;
}
.num {
  color: var(--gold);
  font-family: var(--f-title);
  font-weight: 400;
  font-variant-numeric: tabular-nums;
  text-align: right;
  white-space: nowrap;
}
.go {
  display: grid;
  place-items: center;
  height: 28px;
  border-radius: 6px;
  color: var(--gain);
  text-decoration: none;
}
.go:hover {
  background: color-mix(in srgb, var(--gain) 14%, transparent);
}
.icon-btn {
  width: 28px;
  height: 28px;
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
.empty-state {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: center;
  gap: 12px;
  padding: 12px;
  background: color-mix(in srgb, var(--tint) 2%, transparent);
  border: 1px dashed var(--panel-line);
  border-radius: 8px;
}
.empty-state b {
  color: var(--api);
  font-size: 22px;
}
.empty-state p {
  margin: 0;
  color: var(--sub);
  font-size: 13px;
  line-height: 1.6;
}
.add {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto;
  align-items: start;
  gap: 8px;
  margin-top: 4px;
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
}
.switch {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 12px;
  padding-top: 10px;
  border-top: 1px dashed var(--panel-line);
}
@media (max-width: 520px) {
  .timeline li {
    grid-template-columns: 44px 48px minmax(0, 1fr) auto 26px;
    gap: 6px;
  }
  .add {
    grid-template-columns: 1fr 1fr;
  }
  .add-btn {
    grid-column: 1 / -1;
    margin-top: 0;
  }
}
</style>
