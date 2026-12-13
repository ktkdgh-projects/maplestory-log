<script setup lang="ts">
import type { BossClear, DropSale, FragmentUse, HuntEntry, ItemFlow, ItemFlowLine, MesoEntry } from '#shared/types'
import { ITEM_FLOW_LABELS } from '#shared/data/mesoEntries'
import { fragmentWorth, mesoPerHour } from '#shared/calc/ledger'
import { bossOrder } from '#shared/data/bosses'
import { dropSaleNet, mesoEntryDelta } from '#shared/calc/meso'
import { clearMeso, lootMeso } from '#shared/calc/boss'

const props = defineProps<{ date: string, hunts: HuntEntry[], clears: BossClear[], items: ItemFlow[], itemLines: ItemFlowLine[], sales: DropSale[], entries: MesoEntry[], feeRate: number, balance: number | null, fragmentPrice: number | null, fragmentUses: FragmentUse[], fragmentLeft: number | null }>()

const FRAGMENT_ICON = '/icons/sol-erda-fragment.png'
const useOpen = ref(false)

const sum = <T>(list: T[], pick: (x: T) => number) => list.reduce((n, x) => n + pick(x), 0)
// 종류 제목 옆에 그날 건수와 합계를 적는다
const notes = computed(() => {
  const note = (count: number, unit: string, amount: number) => (count ? `${count}${unit} · ${formatSigned(amount)}` : '없음')
  return {
    hunt: note(props.hunts.length, '번', sum(props.hunts, h => h.meso)),
    boss: note(props.clears.length, '마리', sum(props.clears, clearMeso)),
    item: note(props.itemLines.length, '건', sum(props.itemLines, l => l.amount)),
    entry: note(props.entries.length + props.sales.length, '건', sum(props.entries, mesoEntryDelta) + sum(props.sales, dropSaleNet)),
  }
})
const emit = defineEmits<{ changed: [] }>()

// 'new'는 새 사냥 기록, 그 밖에는 고치는 기록의 id
const editing = ref<string | 'new' | null>(null)
const editingHunt = computed(() => (editing.value && editing.value !== 'new' ? props.hunts.find(h => h.id === editing.value) ?? null : null))
const huntTitle = computed(() => `${formatMonthDay(props.date)} 사냥 ${editingHunt.value ? '고치기' : '기록'}`)

const entryOpen = ref(false)
const editingEntry = ref<MesoEntry | null>(null)
function openEntry(entry: MesoEntry | null) {
  editingEntry.value = entry
  entryOpen.value = true
}
const entryDetail = (e: MesoEntry) => [e.item && e.count ? `${e.item} ${e.count.toLocaleString('ko-KR')}개` : e.item, e.cash && e.amount ? `1억당 ${Math.round(e.cash / (e.amount / 1e8)).toLocaleString('ko-KR')}원` : '', e.memo].filter(Boolean).join(' · ')

// 보스가 많으면 길게 늘어지므로 캐릭터별 한 줄로 묶는다
const openGroup = ref<string | null>(null)
const clearGroups = computed(() => {
  const groups = new Map<string, { ocid: string, name: string, clears: BossClear[], meso: number, loot: number }>()
  for (const c of props.clears) {
    const g = groups.get(c.ocid) ?? groups.set(c.ocid, { ocid: c.ocid, name: c.name, clears: [], meso: 0, loot: 0 }).get(c.ocid)!
    g.clears.push(c)
    g.meso += clearMeso(c)
    g.loot += lootMeso(c)
  }
  for (const g of groups.values()) g.clears.sort((a, b) => bossOrder(a.bossId) - bossOrder(b.bossId))
  return [...groups.values()].sort((a, b) => b.meso - a.meso)
})

type Filter = 'all' | 'hunt' | 'boss' | 'item' | 'entry'
const filter = ref<Filter>('all')
const shows = (key: Filter) => filter.value === 'all' || filter.value === key
// 전체에서는 빈 종류를 제목 줄만 남겨 자리를 아끼고, 한 종류만 볼 때는 빈 안내를 띄운다
const emptyShown = (key: Filter) => filter.value === key

watch(() => props.date, () => {
  editing.value = null
  openGroup.value = null
})

// 공용 확인 모달에서 지우므로 실패하면 그 모달에 오류가 뜬다
const { ask } = useConfirm()
async function remove(path: string, name: string, amount: number) {
  const ok = await ask({ title: '기록 지우기', name, detail: formatDay(props.date), amount, note: '지우면 보유 메소와 메소 내역에서도 빠지고 되돌릴 수 없어요.', run: () => $fetch(path, { method: 'DELETE' }) })
  if (ok) emit('changed')
}
// 조각 사용은 메소가 없어 확인 창에 금액 대신 개수를 적는다
async function removeUse(use: FragmentUse) {
  const ok = await ask({ title: '기록 지우기', name: `조각 사용 ${use.count.toLocaleString('ko-KR')}개`, detail: formatDay(props.date), note: '지우면 안 판 조각이 그만큼 다시 늘어나요.', run: () => $fetch(`/api/ledger/fragment-uses/${use.id}`, { method: 'DELETE' }) })
  if (ok) emit('changed')
}
function onSaved() {
  editing.value = null
  emit('changed')
}
// 시간당 메소: 1억 넘으면 1.16억처럼, 아니면 만 단위
function perHour(meso: number, minutes: number) {
  const v = mesoPerHour(meso, minutes) ?? 0
  return v >= 100_000_000 ? `${(Math.floor(v / 1_000_000) / 100).toFixed(2)}억` : formatKoreanNumber(v)
}
</script>

<template>
  <div class="day">
    <LedgerDaySummary v-model:filter="filter" :date="date" :hunts="hunts" :clears="clears" :items="items" :item-lines="itemLines" :sales="sales" :entries="entries" />

    <div class="list">
    <section v-show="shows('hunt')" class="sec" style="--c: var(--exp)">
      <header class="sec-head">
        <i class="dot" />
        <h3>사냥</h3>
        <span class="sec-note">{{ notes.hunt }}</span>
        <button type="button" class="add" @click="useOpen = true">조각 사용</button>
        <button type="button" class="add" @click="editing = 'new'">+ 기록</button>
      </header>
      <ul v-if="hunts.length" class="rows">
        <li v-for="h in hunts" :key="h.id">
          <div class="r">
            <span class="ic"><LedgerCoinIcon /></span>
            <span class="main">
              <b class="ellipsis">{{ h.minutes ? formatHuntTime(h.minutes) : '사냥' }}</b>
            </span>
            <b class="amt gain">+{{ formatKoreanNumber(h.meso) }}</b>
            <span class="acts">
              <LedgerAct kind="edit" label="고치기" @click="editing = h.id" />
              <LedgerAct kind="del" label="지우기" @click="remove(`/api/ledger/hunts/${h.id}`, h.minutes ? `사냥 ${formatHuntTime(h.minutes)}` : '사냥', h.meso)" />
            </span>
            <span v-if="h.minutes || HUNT_DROPS.some(d => h[d.key])" class="sub-line">
              <span v-if="h.minutes" class="stat"><i>시간당</i><b>{{ perHour(h.meso, h.minutes) }}</b></span>
              <span v-for="d in HUNT_DROPS.filter(d => h[d.key])" :key="d.key" class="stat" :title="d.label">
                <img v-if="d.key === 'fragments'" :src="FRAGMENT_ICON" alt=""><i v-else>{{ d.short }}</i>
                <b>{{ h[d.key].toLocaleString('ko-KR') }}</b>
                <em v-if="d.key === 'fragments' && fragmentPrice">{{ formatShortNumber(fragmentWorth(h.fragments, fragmentPrice)) }}</em>
              </span>
            </span>
          </div>
        </li>
      </ul>
      <p v-else-if="editing !== 'new' && emptyShown('hunt') && !fragmentUses.length" class="empty">사냥 기록이 없어요</p>
      <ul v-if="fragmentUses.length" class="rows">
        <li v-for="u in fragmentUses" :key="u.id">
          <div class="r">
            <span class="ic img"><img :src="FRAGMENT_ICON" alt=""></span>
            <span class="main">
              <b>조각 사용</b>
              <small class="ellipsis">{{ u.memo || '메모 없음' }}</small>
            </span>
            <b class="amt used">-{{ u.count.toLocaleString('ko-KR') }}개</b>
            <span class="acts">
              <LedgerAct kind="del" label="지우기" @click="removeUse(u)" />
            </span>
          </div>
        </li>
      </ul>
    </section>

    <section v-show="shows('boss')" class="sec" style="--c: var(--api)">
      <header class="sec-head">
        <i class="dot" />
        <h3>보스</h3>
        <span class="sec-note">{{ notes.boss }}</span>
        <NuxtLink :to="{ path: '/ledger/bosses', query: { date } }" class="add">체크하기 →</NuxtLink>
      </header>
      <ul v-if="clears.length" class="rows">
        <LedgerDayBossGroup v-for="g in clearGroups" :key="g.ocid" :group="g" :open="openGroup === g.ocid" @toggle="openGroup = openGroup === g.ocid ? null : g.ocid" @remove="remove" />
      </ul>
      <p v-else-if="emptyShown('boss')" class="empty">잡은 보스가 없어요</p>
    </section>

    <section v-show="shows('item')" class="sec" style="--c: var(--loss)">
      <header class="sec-head">
        <i class="dot" />
        <h3>장비</h3>
        <span class="sec-note">{{ notes.item }}</span>
        <NuxtLink to="/items" class="add">장비 결산 →</NuxtLink>
      </header>
      <ul v-if="itemLines.length" class="rows">
        <li v-for="(l, k) in itemLines" :key="k">
          <div class="r">
            <span class="ic" :class="{ img: l.icon }">
              <img v-if="l.icon" :src="l.icon" alt="">
              <svg v-else viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16v13H4zM9 7V4h6v3" /></svg>
            </span>
            <span class="main">
              <b class="ellipsis">{{ l.name }}</b>
              <small class="ellipsis">{{ itemPartLabels(l) }}</small>
            </span>
            <b class="amt" :class="l.amount < 0 ? 'loss' : 'gain'">{{ formatSigned(l.amount) }}</b>
            <span class="acts" />
            <!-- 구매·강화·판매가 한 줄에 합쳐졌으면 종류별 금액을 아래 줄에 나눠 보여 준다 -->
            <span v-if="l.parts.length > 1" class="sub-line">
              <span v-for="p in l.parts" :key="p.kind" class="stat"><i>{{ ITEM_FLOW_LABELS[p.kind] }}</i><b>{{ formatSigned(p.amount) }}</b></span>
            </span>
          </div>
        </li>
      </ul>
      <p v-else-if="emptyShown('item')" class="empty">장비 결산에 적은 금액이 없어요</p>
    </section>

    <section v-show="shows('entry')" class="sec" style="--c: var(--calc)">
      <header class="sec-head">
        <i class="dot" />
        <h3>직접 등록</h3>
        <span class="sec-note">{{ notes.entry }}</span>
        <button type="button" class="add" @click="openEntry(null)">+ 기록</button>
      </header>
      <ul v-if="entries.length || sales.length" class="rows">
        <li v-for="s in sales" :key="s.id" style="--c: var(--gain)">
          <LedgerSaleForm v-if="editing === s.id" :date="date" :fee-rate="feeRate" :sale="s" @saved="onSaved" @cancel="editing = null" />
          <div v-else class="r">
            <span class="ic img"><img src="/icons/sol-erda-fragment.png" alt=""></span>
            <span class="main">
              <b>조각 판매 {{ s.count.toLocaleString('ko-KR') }}개</b>
              <small class="ellipsis">개당 {{ formatKoreanNumber(s.unitPrice) }} · 수수료 {{ Math.round(s.fee * 100) }}%</small>
            </span>
            <b class="amt gain">+{{ formatKoreanNumber(dropSaleNet(s)) }}</b>
            <span class="acts">
              <LedgerAct kind="edit" label="고치기" @click="editing = s.id" />
              <LedgerAct kind="del" label="지우기" @click="remove(`/api/ledger/sales/${s.id}`, `조각 ${s.count.toLocaleString('ko-KR')}개 판매`, dropSaleNet(s))" />
            </span>
          </div>
        </li>
        <li v-for="e in entries" :key="e.id">
          <div class="r">
            <span class="ic" :class="{ img: e.icon }">
              <img v-if="e.icon" :src="e.icon" alt="">
              <svg v-else viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4ZM13 7l4 4" /></svg>
            </span>
            <span class="main">
              <b class="ellipsis">{{ mesoEntryLabel(e.type) }}</b>
              <small class="ellipsis">{{ entryDetail(e) || '메모 없음' }}</small>
            </span>
            <b class="amt" :class="mesoEntryDelta(e) < 0 ? 'loss' : 'gain'">{{ formatSigned(mesoEntryDelta(e)) }}</b>
            <span class="acts">
              <LedgerAct kind="edit" label="고치기" @click="openEntry(e)" />
              <LedgerAct kind="del" label="지우기" @click="remove(`/api/ledger/entries/${e.id}`, mesoEntryLabel(e.type), mesoEntryDelta(e))" />
            </span>
          </div>
        </li>
      </ul>
      <p v-else-if="emptyShown('entry')" class="empty">직접 등록한 기록이 없어요</p>
    </section>
    </div>
    <AppModal :model-value="editing !== null" :title="huntTitle" :width="440" @update:model-value="(v: boolean) => { if (!v) editing = null }">
      <LedgerHuntForm v-if="editing !== null" :key="`${editing}-${date}`" :date="date" :entry="editingHunt" :fragment-price="fragmentPrice" @saved="onSaved" @cancel="editing = null" />
    </AppModal>
    <LedgerFragmentUseModal v-model="useOpen" :date="date" :left="fragmentLeft" @saved="emit('changed')" />
    <LedgerEntryModal v-model="entryOpen" :entry="editingEntry" :date="date" :fee-rate="feeRate" :balance="balance" @saved="emit('changed')" />
  </div>
</template>

<style scoped>
.day {
  display: flex;
  flex-direction: column;
  gap: 14px;
  height: 100%;
  min-height: 0;
}
.list {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  margin-right: -14px;
  padding-right: 14px;
  overflow-y: auto;
  scrollbar-gutter: stable;
}
/* 종류마다 가는 선 하나로 나누고, 버튼은 제목 줄 오른쪽 끝 글자 버튼 */
.dot {
  display: none;
}
.sec {
  display: grid;
  flex: none;
  gap: 2px;
  padding: 10px 0;
  border-bottom: 1px solid var(--panel-line);
}
.sec:last-child {
  border-bottom: 0;
}
.sec-head {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 30px;
}
h3 {
  flex: none;
  margin: 0;
  font-family: var(--f-title);
  font-size: 14.5px;
}
.sec-note {
  min-width: 0;
  overflow: hidden;
  color: var(--faint);
  font-size: 12.5px;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.add {
  display: inline-flex;
  align-items: center;
  height: 28px;
  margin-left: auto;
  padding: 0 2px;
  background: none;
  border: 0;
  color: var(--sub);
  font: 600 13px var(--f-body);
  text-decoration: none;
  white-space: nowrap;
  cursor: pointer;
  transition: color var(--fast) ease;
}
.add:hover {
  color: var(--text);
}
/* 새로 적는 버튼만 강조 색 */
.add:last-child:not(a) {
  color: var(--gold);
}
.add:last-child:not(a):hover {
  filter: brightness(1.1);
}
/* 적는 칸이 열려 있는 동안에도 자리는 남겨 제목 줄이 흔들리지 않게 한다 */
.add + .add {
  margin-left: 4px;
}
.amt.used {
  color: var(--sub);
}
.rows {
  display: grid;
  margin: 0;
  padding: 0;
  list-style: none;
}
.r {
  display: grid;
  grid-template-columns: 30px minmax(0, 1fr) auto auto;
  align-items: center;
  gap: 10px;
  min-height: 46px;
  padding: 6px 0;
  border-top: 1px solid color-mix(in srgb, var(--panel-line) 60%, transparent);
}
.ic {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  background: var(--win);
  border: 1px solid var(--panel-line);
  border-radius: 8px;
  color: var(--sub);
}
.ic.img {
  background: none;
  border: 0;
}
.ic img {
  width: 26px;
  height: 26px;
  object-fit: contain;
  image-rendering: pixelated;
}
.ic svg:not(.coin) {
  width: 15px;
  height: 15px;
  fill: none;
  stroke: currentcolor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 2;
}
.main {
  display: grid;
  gap: 1px;
  min-width: 0;
}
.main b {
  font-size: 13.5px;
  font-weight: 700;
}
.main b small,
.main > small {
  color: var(--sub);
  font-size: 12px;
  font-weight: 400;
}
/* 줄 아래 덧줄(사냥의 시간당·조각·주흔, 장비의 종류별 금액): 이름은 흐리게, 숫자는 진하게 */
.sub-line {
  display: flex;
  grid-column: 2 / -1;
  margin-top: -6px;
  align-items: center;
  gap: 12px;
  min-width: 0;
  overflow: hidden;
  font-size: 12.5px;
  white-space: nowrap;
}
.stat {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.stat i {
  color: var(--faint);
  font-style: normal;
}
.stat b {
  color: var(--text);
  font-weight: 700;
}
.stat img {
  width: 14px;
  height: 14px;
}
.stat em {
  padding: 0 5px;
  border-radius: 4px;
  background: color-mix(in srgb, var(--gold) 14%, transparent);
  color: var(--gold);
  font-size: 11px;
  font-style: normal;
  font-weight: 700;
  line-height: 16px;
}
.amt {
  font-family: var(--f-title);
  font-size: 14.5px;
  white-space: nowrap;
}
.gain {
  color: var(--gain);
}
.loss {
  color: var(--loss);
}
/* 버튼이 하나뿐인 줄도 두 칸 자리를 잡아 금액이 한 줄로 맞는다 */
.acts {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 2px;
  min-width: 62px;
}
.empty {
  margin: 0;
  padding: 6px 0 2px;
  color: var(--faint);
  font-size: 12.5px;
}
@media (max-width: 520px) {
  /* 좁으면 이름 줄을 통째로 쓰고, 금액은 덧말 줄 오른쪽으로 내린다 */
  .r {
    grid-template-columns: 28px minmax(0, 1fr) auto auto;
    grid-template-areas: "ic title title acts" "ic sub amt acts";
    column-gap: 8px;
    row-gap: 1px;
  }
  .r > .ic {
    grid-area: ic;
  }
  .r > .main {
    display: contents;
  }
  .main > :first-child {
    grid-area: title;
    min-width: 0;
  }
  .main > :nth-child(2) {
    grid-area: sub;
    align-self: center;
    min-width: 0;
  }
  .r > .amt {
    grid-area: amt;
    font-size: 14px;
  }
  .r > .acts {
    grid-area: acts;
    min-width: 0;
  }
}
</style>
