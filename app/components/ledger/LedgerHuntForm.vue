<script setup lang="ts">
import type { HuntEntry, HuntInput } from '#shared/types'
import { fragmentWorth, mesoPerHour } from '#shared/calc/ledger'

// 사냥 기록 창 안의 입력. fragmentPrice: 조각을 최근에 판 값(수수료 뺀 개당 메소). 적는 조각을 메소로 쳐서 보여 준다
const props = defineProps<{ date: string, entry: HuntEntry | null, fragmentPrice?: number | null }>()
const emit = defineEmits<{ saved: [], cancel: [] }>()

const FRAGMENT_ICON = '/icons/sol-erda-fragment.png'
const e = props.entry
const form = reactive({ minutes: e?.minutes ?? null, fragments: e?.fragments || null, traces: e?.traces || null } as { minutes: number | null, fragments: number | null, traces: number | null })
const meso = ref<number | null>(e?.meso || null)
const busy = ref(false)
const failure = ref('')
const perHour = computed(() => mesoPerHour(meso.value ?? 0, form.minutes ?? 0))
// 숫자 칸을 비우면 ''가 들어오므로 0으로 본다
const num = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0)
const fragWorth = computed(() => fragmentWorth(num(form.fragments), props.fragmentPrice))

async function submit() {
  // 메모 칸은 없앴다. 예전에 적어 둔 메모는 고칠 때 지우지 않고 그대로 둔다
  const body: HuntInput = { date: e?.date ?? props.date, meso: meso.value ?? 0, fragments: num(form.fragments), traces: num(form.traces), minutes: form.minutes, memo: e?.memo ?? null }
  if (!body.meso && !body.fragments && !body.traces) {
    failure.value = '번 메소나 조각·주흔 중 하나는 적어 주세요.'
    return
  }
  busy.value = true
  failure.value = ''
  try {
    if (props.entry) await $fetch(`/api/ledger/hunts/${props.entry.id}`, { method: 'PUT', body })
    else await $fetch('/api/ledger/hunts', { method: 'POST', body })
    emit('saved')
  }
  catch (error) {
    failure.value = errorMessage(error)
  }
  finally {
    busy.value = false
  }
}
</script>

<template>
  <form class="form" novalidate @submit.prevent="submit">
    <section class="sec">
      <div class="sec-h">
        <span>소재비 <small>1개 = {{ SOJAEBI_MINUTES }}분</small></span>
        <b class="per-hour" :class="{ off: !perHour }">시간당 {{ perHour ? formatKoreanNumber(perHour) : '-' }}</b>
      </div>
      <div class="sojaebi" role="radiogroup" aria-label="소재비 개수">
        <button
          v-for="n in SOJAEBI_MAX"
          :key="n"
          type="button"
          role="radio"
          class="count"
          :class="{ on: form.minutes === n * SOJAEBI_MINUTES }"
          :aria-checked="form.minutes === n * SOJAEBI_MINUTES"
          @click="form.minutes = form.minutes === n * SOJAEBI_MINUTES ? null : n * SOJAEBI_MINUTES"
        >
          {{ n }}
        </button>
      </div>
    </section>

    <section class="sec">
      <MesoInput id="hunt-meso" v-model="meso" label="번 메소" class="meso" @input="failure = ''" />
    </section>

    <section class="drops">
      <label v-for="d in HUNT_DROPS" :key="d.key" :for="`hunt-${d.key}`" class="drop">
        <span class="drop-h">
          <img v-if="d.key === 'fragments'" :src="FRAGMENT_ICON" alt="">
          {{ d.label }}
          <small v-if="d.key === 'fragments'" class="worth" :class="{ off: !fragWorth }">≈ {{ fragWorth ? formatKoreanNumber(fragWorth) : '-' }}</small>
        </span>
        <span class="drop-in">
          <input :id="`hunt-${d.key}`" v-model.number="form[d.key]" type="number" min="0" inputmode="numeric" class="field-input" placeholder="0" @input="failure = ''">
          <em>개</em>
        </span>
      </label>
    </section>

    <!-- 늘 자리를 잡아 두어 오류가 떠도 버튼이 밀리지 않는다 -->
    <p class="fail" :class="{ show: failure }" role="alert">{{ failure || ' ' }}</p>
    <div class="foot">
      <button type="button" class="btn ghost compact" @click="emit('cancel')">취소</button>
      <button class="btn compact" :disabled="busy">{{ entry ? '고치기' : '기록하기' }}</button>
    </div>
  </form>
</template>

<style scoped>
.form {
  display: grid;
  gap: 18px;
}
.sec {
  display: grid;
  gap: 8px;
}
.sec-h {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  color: var(--sub);
  font-size: 13px;
  font-weight: 600;
}
.sec-h small {
  margin-left: 4px;
  color: var(--faint);
  font-size: 12px;
  font-weight: 500;
}
.per-hour {
  color: var(--gold);
  font-family: var(--f-title);
  font-size: 14px;
}
.off {
  visibility: hidden;
}
/* 소재비 1~10개를 한 줄 세그먼트로 */
.sojaebi {
  display: grid;
  grid-template-columns: repeat(10, minmax(0, 1fr));
  gap: 2px;
  padding: 3px;
  background: var(--sunk);
  border: 1px solid var(--panel-line);
  border-radius: 10px;
}
.count {
  height: 34px;
  padding: 0;
  background: none;
  border: 0;
  border-radius: 7px;
  color: var(--sub);
  font-family: var(--f-title);
  font-size: 15px;
  cursor: pointer;
  transition: background var(--fast) ease, color var(--fast) ease;
}
.count:hover {
  color: var(--text);
}
.count.on {
  background: var(--gold);
  color: var(--on-gold);
}
.meso :deep(.field-input) {
  min-height: 44px;
  font-family: var(--f-title);
  font-size: 18px;
}
.drops {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 12px;
}
.drop {
  display: grid;
  align-content: start;
  gap: 6px;
  min-width: 0;
}
.drop-h {
  display: flex;
  align-items: center;
  gap: 5px;
  height: 18px;
  color: var(--sub);
  font-size: 13px;
  font-weight: 600;
}
.drop-h img {
  width: 16px;
  height: 16px;
}
.drop-in {
  position: relative;
  display: block;
}
.drop-in .field-input {
  min-height: 40px;
  padding-right: 32px;
  font-family: var(--f-title);
  font-size: 16px;
  text-align: right;
}
.drop-in em {
  position: absolute;
  top: 50%;
  right: 12px;
  translate: 0 -50%;
  color: var(--faint);
  font-size: 13px;
  font-style: normal;
  pointer-events: none;
}
.worth {
  margin-left: auto;
  color: var(--gold);
  font-size: 12.5px;
  font-weight: 600;
}
.fail {
  height: 18px;
  margin: -8px 0 -8px;
  overflow: hidden;
  color: var(--loss);
  font-size: 12.5px;
  line-height: 18px;
  white-space: nowrap;
  text-overflow: ellipsis;
  opacity: 0;
}
.fail.show {
  opacity: 1;
}
.foot {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
@media (max-width: 480px) {
  .sojaebi {
    grid-template-columns: repeat(5, minmax(0, 1fr));
  }
}
</style>
