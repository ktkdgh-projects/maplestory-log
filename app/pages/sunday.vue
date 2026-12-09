<script setup lang="ts">
import type { SundayNotice, SundayResponse } from '#shared/types'
import { SUNDAY_STARFORCE_EFFECTS } from '#shared/data/starforce'

useHead({ title: '썬데이 메이플 · 메이플스토리로그' })

const route = useRoute()
const { data, pending, error, refresh } = await useLazyFetch<SundayResponse>('/api/sunday', { server: false })

// ?preview=waiting 이면 이번 주 공지가 없는 것처럼 발표 전 화면을 미리 본다
const preview = computed(() => route.query.preview === 'waiting')
const current = computed(() => (preview.value ? null : data.value?.current ?? null))
const history = computed(() => {
  const list = data.value?.history ?? []
  return preview.value && data.value?.current ? [data.value.current, ...list] : list
})
const lastWeek = computed(() => (current.value ? null : history.value[0] ?? null))

watch(() => current.value?.id, (id) => {
  if (id) markSundaySeen(id)
}, { immediate: true })

// 남은 시간 표시용 시계. 발표를 기다리는 동안은 5분마다 넥슨 공지를 다시 확인한다
const now = ref(Date.now())
let clock: ReturnType<typeof setInterval> | undefined
let poll: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  clock = setInterval(() => (now.value = Date.now()), 30_000)
  poll = setInterval(() => {
    if (!current.value && !preview.value) refresh()
  }, 5 * 60_000)
})
onBeforeUnmount(() => {
  clearInterval(clock)
  clearInterval(poll)
})

const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR
function kst(ms: number) {
  const d = new Date(ms + 9 * HOUR)
  return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), w: d.getUTCDay(), h: d.getUTCHours(), min: d.getUTCMinutes() }
}
const dayText = (iso: string | number) => {
  const p = kst(typeof iso === 'number' ? iso : Date.parse(iso))
  const year = p.y === kst(now.value).y ? '' : `${p.y}년 `
  return `${year}${p.m + 1}/${p.d} (${WEEKDAYS[p.w]})`
}
const timeText = (iso: string) => {
  const p = kst(Date.parse(iso))
  return `${dayText(iso)} ${String(p.h).padStart(2, '0')}:${String(p.min).padStart(2, '0')}`
}
function leftText(ms: number) {
  if (ms <= 0) return '곧'
  const days = Math.floor(ms / DAY)
  const hours = Math.floor((ms % DAY) / HOUR)
  const minutes = Math.floor((ms % HOUR) / 60_000)
  if (days) return `${days}일 ${hours}시간`
  if (hours) return `${hours}시간 ${minutes}분`
  return `${minutes}분`
}

// 발표 전: 다음 일요일과, 보통 발표하는 금요일 10시
const nextSunday = computed(() => nextKstWeekday(now.value, 0, 0))
const expectedAnnounce = computed(() => nextKstWeekday(now.value, 5, 10))
const announceLate = computed(() => sundayPhase(now.value, null) === 'late')

function status(n: SundayNotice) {
  const start = Date.parse(n.start)
  const end = sundayEndsAt(n.end)
  if (start > now.value) return { label: `예정 · D-${daysUntil(now.value, n.start)}`, tone: 'soon', left: `시작까지 ${leftText(start - now.value)}` }
  if (end > now.value) return { label: '오늘 진행 중', tone: 'live', left: `끝까지 ${leftText(end - now.value)}` }
  return { label: '끝남', tone: 'done', left: '' }
}
// 오른쪽에 크게 볼 공지. 고르지 않았으면 이번 주(없으면 가장 최근) 공지
const notices = computed(() => (current.value ? [current.value, ...history.value] : history.value))
const pickedId = ref<number | null>(null)
const picked = computed(() => notices.value.find(n => n.id === pickedId.value) ?? notices.value[0] ?? null)
const effectText = (n: SundayNotice) => (n.effects ?? []).map(key => SUNDAY_STARFORCE_EFFECTS.find(e => e.key === key)?.label).filter(Boolean).join(' · ')
</script>

<template>
  <PageFrame class="fit" title="썬데이 메이플">
    <template #actions><span class="src">넥슨 이벤트 공지에서 자동으로 가져와요 · {{ data ? timeText(data.checkedAt) : '' }} 확인</span></template>
    <div v-if="error && !data" class="form-error retry">
      <span>{{ errorMessage(error) }}</span>
      <button type="button" class="btn ghost compact" :disabled="pending" @click="refresh()">다시 불러오기</button>
    </div>
    <!-- 브라우저에서만 받아서 처음엔 data가 비어 있다. 그동안 자리를 잡아 둔다 -->
    <div v-else-if="!data" class="skeleton hero-skel" />

    <div v-else class="sunday">
      <!-- 왼쪽: 이번 주 상태 · 결산 · 지난 썬데이 목록 -->
      <div class="left">
        <section v-if="current" class="now">
          <span class="badge" :class="status(current).tone">{{ status(current).label }}</span>
          <h2 class="when">{{ dayText(current.start) }}<small>{{ current.title }}</small></h2>
          <p class="count">{{ [status(current).left, `${timeText(current.publishedAt)} 발표`].filter(Boolean).join(' · ') }}</p>
          <p v-if="current.effects?.length" class="effects">
            <b>스타포스</b> {{ effectText(current) }}
            <NuxtLink to="/calc/starforce" class="origin">계산기 →</NuxtLink>
          </p>
        </section>
        <section v-else class="now">
          <span class="badge soon">발표 전</span>
          <h2 class="when">{{ dayText(nextSunday) }}<small>썬데이 메이플을 기다리는 중</small></h2>
          <p class="count">
            <template v-if="!announceLate">보통 <b>{{ dayText(expectedAnnounce) }} 오전 10시</b> · <b class="gold">{{ leftText(expectedAnnounce - now) }}</b> 남음</template>
            <template v-else>발표 시각이 지났어요 · <b class="gold">곧 올라와요</b></template>
            <HoverInfo title="발표 날" align="left" below class="rule-info">
              <i class="tip" aria-label="발표 날 안내">i</i>
              <template #info>
                <span>금요일이 공휴일이면 목요일, 목·금이 다 공휴일이면 수요일 오전 10시에 올라와요.</span>
                <span>올라오면 이 화면이 바로 바뀌어요.</span>
              </template>
            </HoverInfo>
          </p>
        </section>

        <ReviewSundaySettle v-if="current" :notice="current" live class="settle" />
        <ReviewSundaySettle v-else-if="lastWeek" :notice="lastWeek" :live="false" class="settle" />

        <section class="list-sec">
          <h3>썬데이 기록 <small>{{ notices.length }}개</small></h3>
          <ul class="list">
            <li v-for="n in notices" :key="n.id">
              <button type="button" class="item" :class="{ on: picked?.id === n.id }" :aria-pressed="picked?.id === n.id" @click="pickedId = n.id">
                <img v-if="n.image" :src="n.image" alt="" loading="lazy" class="thumb">
                <span v-else class="thumb none" />
                <span class="item-text">
                  <b>{{ dayText(n.start) }}<em v-if="n.id === current?.id">이번 주</em></b>
                  <small>{{ effectText(n) || n.title }}</small>
                </span>
              </button>
            </li>
            <li v-if="!notices.length" class="empty muted small">아직 모은 공지가 없어요</li>
          </ul>
        </section>
      </div>

      <!-- 오른쪽: 고른 공지 그림을 그대로 크게 -->
      <section class="viewer">
        <header v-if="picked" class="viewer-h">
          <h3>{{ dayText(picked.start) }} {{ picked.title }}</h3>
          <a :href="picked.url" target="_blank" rel="noopener" class="origin">공지 원문 ↗</a>
        </header>
        <div class="poster-scroll">
          <img v-if="picked?.image" :key="picked.id" :src="picked.image" :alt="`${picked.title} 이벤트 내용`" class="poster">
          <p v-else-if="picked" class="muted">공지에 이미지가 없어요. 원문에서 확인해 주세요.</p>
        </div>
      </section>
    </div>
  </PageFrame>
</template>

<style scoped>
.src {
  color: var(--sub);
  font-size: 13px;
}
.hero-skel {
  height: 220px;
}
.retry {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
/* 왼쪽 목록 기둥 · 오른쪽 그림 */
.sunday {
  display: grid;
  flex: 1;
  grid-template-columns: 380px minmax(0, 1fr);
  min-height: 0;
}
.left {
  display: flex;
  flex-direction: column;
  gap: 20px;
  min-height: 0;
  padding-right: 28px;
  border-right: 1px solid var(--panel-line);
}
.viewer {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
  min-height: 0;
  padding-left: 28px;
}
.now {
  display: grid;
  gap: 6px;
}
.badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--sub);
  font-size: 12.5px;
  font-weight: 700;
}
.badge::before {
  content: "";
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--faint);
}
.badge.soon::before,
.badge.live::before {
  background: var(--gold);
}
.badge.live {
  color: var(--text);
}
.when {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 10px;
  margin: 0;
  font-family: var(--f-title);
  font-size: 40px;
  letter-spacing: -0.04em;
  line-height: 1.1;
}
.when small {
  color: var(--sub);
  font-size: 16px;
  letter-spacing: -0.02em;
}
.count {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  margin: 0;
  color: var(--sub);
  font-size: 13.5px;
}
.count b {
  color: var(--text);
}
.gold,
.count b.gold {
  color: var(--gold);
}
.rule-info {
  display: inline-grid;
  margin-left: 2px;
}
.tip {
  display: inline-grid;
  place-items: center;
  width: 15px;
  height: 15px;
  border: 1px solid var(--tip-line);
  border-radius: 50%;
  color: var(--faint);
  font-size: 10px;
  font-style: normal;
  font-weight: 700;
  cursor: help;
}
.effects {
  margin: 0;
  color: var(--text);
  font-size: 13px;
}
.effects b {
  margin-right: 6px;
  color: var(--sub);
}
.origin {
  margin-left: 8px;
  color: var(--sub);
  font-size: 12.5px;
  font-weight: 600;
  text-decoration: none;
}
.origin:hover {
  color: var(--text);
}
.settle {
  padding-top: 18px;
  border-top: 1px solid var(--panel-line);
}
.list-sec {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 10px;
  min-height: 0;
  padding-top: 18px;
  border-top: 1px solid var(--panel-line);
}
.list-sec h3 {
  margin: 0;
  font-family: var(--f-title);
  font-size: 15px;
}
.list-sec h3 small {
  margin-left: 6px;
  color: var(--faint);
  font-family: var(--f-body);
  font-size: 12px;
  font-weight: 500;
}
/* 지난 썬데이를 쭉 내려 보는 목록. 막대가 글자에 붙지 않게 여백을 둔다 */
.list {
  display: grid;
  align-content: start;
  gap: 4px;
  min-height: 0;
  margin: 0 -12px 0 0;
  padding: 0 12px 0 0;
  overflow-y: auto;
  list-style: none;
  scrollbar-width: thin;
}
.item {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 6px;
  background: none;
  border: 1px solid transparent;
  border-radius: 10px;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: background var(--fast) ease, border-color var(--fast) ease;
}
.item:hover {
  background: var(--win);
}
.item.on {
  background: var(--win);
  border-color: color-mix(in srgb, var(--gold) 60%, var(--panel-line));
}
.thumb {
  flex: none;
  width: 72px;
  height: 42px;
  border-radius: 7px;
  object-fit: cover;
  object-position: top;
}
.thumb.none {
  background: var(--sunk);
}
.item-text {
  display: grid;
  min-width: 0;
}
.item-text b {
  font-size: 14px;
}
.item-text em {
  margin-left: 6px;
  color: var(--gold);
  font-size: 11.5px;
  font-style: normal;
}
.item-text small {
  overflow: hidden;
  color: var(--sub);
  font-size: 12px;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.empty {
  padding: 12px 6px;
}
.viewer-h {
  display: flex;
  align-items: baseline;
  gap: 10px;
}
.viewer-h h3 {
  margin: 0;
  font-family: var(--f-title);
  font-size: 17px;
}
.viewer-h .origin {
  margin-left: auto;
}
.poster-scroll {
  flex: 1;
  min-height: 0;
  padding-right: 12px;
  overflow-y: auto;
  scrollbar-width: thin;
}
.poster {
  display: block;
  width: 100%;
  max-width: 880px;
  height: auto;
  margin: 0 auto;
  border-radius: 12px;
}
@media (max-width: 1000px) {
  .sunday {
    grid-template-columns: minmax(0, 1fr);
    gap: 24px;
  }
  .left {
    padding-right: 0;
    border-right: 0;
  }
  .list {
    max-height: 320px;
  }
  .viewer {
    padding-left: 0;
  }
}
@media (max-width: 640px) {
  .when {
    font-size: 32px;
  }
}
</style>
