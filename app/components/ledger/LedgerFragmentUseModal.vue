<script setup lang="ts">
// 조각을 쓴 개수를 적는다(헥사 강화 등). 메소는 그대로이고 안 판 조각에서만 빠진다
const props = defineProps<{ date: string, left: number | null }>()
const open = defineModel<boolean>({ required: true })
const emit = defineEmits<{ saved: [] }>()

const FRAGMENT_ICON = '/icons/sol-erda-fragment.png'
const today = kstToday()
const date = ref(props.date)
const count = ref<number | null>(null)
const memo = ref('')
const busy = ref(false)
const failure = ref('')

watch(open, (value) => {
  if (!value) return
  date.value = props.date
  count.value = null
  memo.value = ''
  failure.value = ''
})
const countText = computed({
  get: () => (count.value === null ? '' : count.value.toLocaleString('ko-KR')),
  set: (input: string) => {
    const digits = input.replace(/\D/g, '').slice(0, 6)
    count.value = digits ? Number(digits) : null
    failure.value = ''
  },
})

async function save() {
  if (!count.value) {
    failure.value = '쓴 개수를 적어 주세요.'
    return
  }
  busy.value = true
  failure.value = ''
  try {
    await $fetch('/api/ledger/fragment-uses', { method: 'POST', body: { date: date.value, count: count.value, memo: memo.value } })
    emit('saved')
    open.value = false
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
  <AppModal v-model="open" title="조각 사용" :width="400">
    <form class="form" novalidate @submit.prevent="save">
      <div class="stock">
        <img :src="FRAGMENT_ICON" alt="">
        <span class="now"><small>안 판 조각</small><b>{{ left === null ? '-' : `${left.toLocaleString('ko-KR')}개` }}</b></span>
        <i>→</i>
        <span class="after"><small>쓴 뒤</small><b :class="{ minus: left !== null && left - (count ?? 0) < 0 }">{{ left === null ? '-' : `${(left - (count ?? 0)).toLocaleString('ko-KR')}개` }}</b></span>
      </div>

      <div class="grid">
        <div class="field">
          <span class="label">날짜</span>
          <DatePicker v-model="date" :max="today" field />
        </div>
        <label class="field" for="fragment-use-count">
          <span class="label">쓴 개수</span>
          <span class="count-box">
            <input id="fragment-use-count" v-model="countText" class="field-input" inputmode="numeric" autocomplete="off" placeholder="0">
            <small>개</small>
          </span>
        </label>
      </div>
      <label class="field" for="fragment-use-memo">
        <span class="label">메모 <small>선택</small></span>
        <input id="fragment-use-memo" v-model="memo" class="field-input" maxlength="200" placeholder="예: 헥사 스킬 강화">
      </label>

      <p class="hint-line" role="status">{{ failure || ' ' }}</p>
      <div class="actions">
        <button type="button" class="btn ghost compact" @click="open = false">취소</button>
        <button class="btn compact" :disabled="busy">기록하기</button>
      </div>
    </form>
  </AppModal>
</template>

<style scoped>
.form {
  display: grid;
  gap: 12px;
}
.stock {
  display: grid;
  grid-template-columns: 32px minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  background: color-mix(in srgb, #b79cff 9%, var(--panel));
  border: 1px solid color-mix(in srgb, #b79cff 35%, var(--panel-line));
  border-radius: 10px;
}
.stock img {
  width: 32px;
  height: 32px;
  image-rendering: pixelated;
}
.stock span {
  display: grid;
}
.stock small {
  color: var(--sub);
  font-size: 12px;
}
.stock b {
  font-family: var(--f-title);
  font-size: 18px;
  font-weight: 400;
  font-variant-numeric: tabular-nums;
}
.stock .after b {
  color: #b79cff;
}
.stock b.minus {
  color: var(--loss);
}
.stock i {
  color: var(--sub);
  font-style: normal;
}
.grid {
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr);
  gap: 8px;
}
.field {
  display: grid;
  gap: 3px;
  min-width: 0;
}
.field :deep(.trigger),
.field .field-input {
  min-height: 42px;
}
.label {
  color: var(--sub);
  font-size: 13px;
}
.label small {
  color: var(--faint);
}
.count-box {
  position: relative;
  display: block;
}
.count-box input {
  padding-right: 30px;
  font-variant-numeric: tabular-nums;
  text-align: right;
}
.count-box small {
  position: absolute;
  top: 50%;
  right: 12px;
  color: var(--sub);
  transform: translateY(-50%);
}
.hint-line {
  min-height: 18px;
  margin: -4px 0 0;
  color: var(--loss);
  font-size: 12.5px;
}
.actions {
  display: flex;
  justify-content: flex-end;
  gap: 6px;
}
</style>
