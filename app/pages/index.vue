<script setup lang="ts">
import type { CharacterDetail } from '#shared/types'

const FEATURES = [
  { tag: 'AUTO', title: '매일 자동 스냅샷', text: '레벨·경험치·전투력을 매일 새벽 모아 날짜별로 쌓아요.' },
  { tag: 'GROWTH', title: '한눈에 보는 성장', text: '날마다 얻은 경험치와 전투력 변화를 막대와 그래프로 보여줘요.' },
  { tag: 'SAFE', title: '키는 암호화 보관', text: '키는 서버에만 암호화해 두고, 화면엔 끝 네 자리만 보여요.' },
] as const

const route = useRoute()
const { me } = await useMe()

const name = computed(() => (typeof route.query.name === 'string' ? route.query.name.trim() : '') || me.value?.main?.name || '')

// 서버가 1시간 캐시하므로 다시 들어오면 받아 둔 값을 그대로 쓴다
const { getCachedData } = useRevisitCache()
const { data: character, error, status, execute } = useFetch<CharacterDetail>(
  () => `/api/character/${encodeURIComponent(name.value)}`,
  { immediate: !!name.value, watch: false, getCachedData },
)
const refreshing = ref(false)
const refreshError = ref('')
watch(name, (value) => {
  refreshError.value = ''
  if (value) execute()
})

// 최신화는 서버 캐시를 건너뛰고 넥슨에서 바로 다시 받는다
async function refreshCharacter() {
  refreshing.value = true
  refreshError.value = ''
  try {
    character.value = await $fetch<CharacterDetail>(`/api/character/${encodeURIComponent(name.value)}`, { query: { fresh: '1' } })
  }
  catch (e) {
    refreshError.value = errorMessage(e)
  }
  finally {
    refreshing.value = false
  }
}

// 서버 렌더링과 어긋나지 않게 화면에 붙은 뒤에만 재고, 1분마다 다시 잰다
const now = ref<number | null>(null)
let clock: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  now.value = Date.now()
  clock = setInterval(() => (now.value = Date.now()), 60_000)
})
onBeforeUnmount(() => clearInterval(clock))
const fetchedAgo = computed(() => {
  if (now.value === null || !character.value) return ''
  const minutes = Math.floor((now.value - Date.parse(character.value.fetchedAt)) / 60_000)
  return minutes < 1 ? '방금' : minutes < 60 ? `${minutes}분 전` : `${Math.floor(minutes / 60)}시간 전`
})

useHead(() => ({ title: name.value ? `${name.value} · 메이플스토리로그` : '메이플스토리로그' }))
</script>

<template>
  <Transition name="fade" mode="out-in">
    <div v-if="!name" key="intro" class="intro fit">
      <FieldScene class="hero" height="auto" :leaves="9" style="--ground-height: 56px">
        <div class="hero-text">
          <p class="eyebrow">MAPLESTORY LOG</p>
          <h1>내 캐릭터의 하루하루를<br><em>게임 화면 그대로</em> 기록해요</h1>
          <p class="lead">넥슨 Open API 키만 등록하면 매일 자동으로 성장 기록이 쌓여요.</p>
          <div class="actions">
            <NuxtLink to="/login" class="btn">API 키 등록하기</NuxtLink>
            <NuxtLink to="/guide/api-key" class="btn ghost">키 발급 방법</NuxtLink>
          </div>
        </div>
      </FieldScene>
      <div class="features stagger">
        <GameWindow v-for="f in FEATURES" :key="f.tag" :title="f.title" :sub="f.tag">
          <p class="muted">{{ f.text }}</p>
        </GameWindow>
      </div>
    </div>

    <PageFrame v-else-if="status === 'pending'" key="loading" class="fit" title="캐릭터 정보" aria-busy="true" aria-label="불러오는 중">
      <div class="board">
        <div class="col">
          <div class="skeleton" style="height: 56px; width: 70%" />
          <div class="skeleton" style="height: 60px" />
          <div class="skeleton grow" />
        </div>
        <div class="col">
          <div class="skeleton-slots">
            <div v-for="i in 28" :key="i" class="skeleton" />
          </div>
        </div>
        <div class="col">
          <div v-for="i in 8" :key="i" class="skeleton" style="height: 28px" />
        </div>
      </div>
    </PageFrame>

    <PageFrame v-else-if="error" key="error" title="캐릭터 정보">
      <div class="fail">
        <p class="muted">{{ errorMessage(error) }}</p>
        <button type="button" class="btn ghost compact" @click="execute()">다시 불러오기</button>
      </div>
    </PageFrame>

    <PageFrame v-else-if="character" :key="character.ocid" class="fit" title="캐릭터 정보">
      <template #actions>
        <!-- 언제 받은 정보인지, 최신화 실패 이유를 같은 자리에 보여 줘서 줄이 생기지 않는다 -->
        <span class="fetched ellipsis" :class="{ failed: refreshError && !refreshing }" role="status">
          {{ refreshing ? '최신 정보 받는 중…' : refreshError ? `최신화하지 못했어요 · ${refreshError}` : fetchedAgo ? `${fetchedAgo} 정보` : '' }}
        </span>
        <button type="button" class="refresh" :disabled="refreshing" @click="refreshCharacter">새로 불러오기</button>
      </template>
      <div class="board">
        <div class="col">
          <CharacterProfile :character="character" />
          <CharacterHighlights :character="character" />
          <CharacterPowerTrend v-if="character.recentPowers?.length" :powers="character.recentPowers" :name="character.name" />
        </div>
        <div class="col">
          <CharacterEquipment :presets="character.presets" :preset-no="character.presetNo" :extras="[character.title, character.android].filter(item => item !== null)" :image-url="character.imageUrl" :name="character.name">
            <CharacterBuildSummary :character="character" />
          </CharacterEquipment>
        </div>
        <div class="col">
          <CharacterDetailTabs :character="character" />
        </div>
      </div>
    </PageFrame>
  </Transition>
</template>

<style scoped>
.intro {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.hero {
  flex: 1;
  min-height: 340px;
  animation: rise-in 0.6s var(--ease-out) backwards;
}
.hero-text {
  position: absolute;
  inset: 0 0 56px;
  z-index: 2;
  display: grid;
  align-content: center;
  justify-items: start;
  gap: 14px;
  padding: 24px clamp(20px, 6vw, 72px);
}
.eyebrow {
  margin: 0;
  color: color-mix(in srgb, var(--tint) 90%, transparent);
  font-family: var(--f-pixel);
  font-size: 13px;
  letter-spacing: 0.25em;
}
.hero h1 {
  margin: 0;
  color: #fff;
  font-family: var(--f-title);
  font-size: clamp(30px, 5vw, 56px);
  font-weight: 400;
  line-height: 1.15;
  text-shadow: 0 3px 0 color-mix(in srgb, var(--sunk) 45%, transparent), 0 8px 24px color-mix(in srgb, var(--sunk) 35%, transparent);
}
.hero em {
  background: linear-gradient(90deg, var(--gold-light), var(--gold-warm));
  background-clip: text;
  color: transparent;
  font-style: normal;
  text-shadow: none;
  filter: drop-shadow(0 3px 0 color-mix(in srgb, var(--sunk) 45%, transparent));
}
.lead {
  margin: 0;
  color: color-mix(in srgb, var(--tint) 92%, transparent);
  font-size: clamp(15px, 1.6vw, 18px);
  text-shadow: 0 1px 6px color-mix(in srgb, var(--sunk) 50%, transparent);
}
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.features {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 14px;
}
.fetched {
  max-width: 360px;
  font-size: 13px;
}
.fetched.failed {
  color: var(--loss);
}
.refresh {
  padding: 0;
  background: none;
  border: 0;
  color: var(--text);
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}
.refresh:hover:not(:disabled) {
  color: var(--gold);
}
.refresh:disabled {
  color: var(--faint);
  cursor: wait;
}
.fail {
  display: grid;
  justify-items: start;
  gap: 10px;
}
/* 세 기둥을 상자 없이 가는 세로선으로만 나눈다 */
.board {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 28px;
  min-height: 0;
}
.col {
  display: flex;
  flex-direction: column;
  gap: 24px;
  min-width: 0;
  min-height: 0;
}
.grow {
  flex: 1;
  min-height: 220px;
}
.skeleton-slots {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 8px;
  max-width: 440px;
}
.skeleton-slots .skeleton {
  aspect-ratio: 1;
}
@media (min-width: 1100px) and (min-height: 700px) {
  .board {
    flex: 1;
    grid-template-columns: minmax(300px, 0.8fr) minmax(0, 1.15fr) minmax(0, 1.05fr);
    grid-template-rows: minmax(0, 1fr);
    gap: 0;
  }
  /* 기둥 안 스크롤 막대는 옆 기둥 선과 내용 사이 가운데쯤에 오게 오른쪽 여백을 나눠 둔다 */
  .col {
    padding: 0 14px 0 28px;
    margin-right: 14px;
    overflow-x: hidden;
    overflow-y: auto;
    scrollbar-gutter: stable;
    scrollbar-width: thin;
  }
  .col:first-child {
    padding-left: 0;
  }
  .col:last-child {
    margin-right: 0;
    padding-right: 0;
    overflow: hidden;
  }
  .col + .col {
    border-left: 1px solid var(--panel-line);
  }
}
@media (max-width: 1099px) {
  .col + .col {
    padding-top: 24px;
    border-top: 1px solid var(--panel-line);
  }
}
</style>
