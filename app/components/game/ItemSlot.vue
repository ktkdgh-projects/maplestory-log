<script setup lang="ts">
const props = defineProps<{ label: string, caption?: string, icon?: string, placeholder?: string, star?: number, grade?: string | null, selected?: boolean }>()
defineEmits<{ select: [event: MouseEvent] }>()

const frame = computed(() => potentialGradeColor(props.grade) ?? 'transparent')
</script>

<template>
  <button
    type="button"
    class="slot"
    :class="{ empty: !icon }"
    :style="{ '--frame': frame }"
    :aria-pressed="selected"
    :aria-label="`${label} 슬롯`"
    :title="label"
    :disabled="!icon"
    @click="$emit('select', $event)"
  >
    <img v-if="icon" :src="icon" alt="" loading="lazy">
    <img v-else-if="placeholder" :src="placeholder" alt="" class="placeholder">
    <span v-else class="label">{{ caption ?? label }}</span>
    <span v-if="star" class="star">★{{ star }}</span>
  </button>
</template>

<style scoped>
/* 칸은 바탕만 살짝, 잠재 등급은 아래 선 한 줄로 */
.slot {
  position: relative;
  display: grid;
  place-items: center;
  aspect-ratio: 1;
  width: 100%;
  padding: 0;
  overflow: visible;
  background: var(--win);
  border: 0;
  border-radius: 9px;
  box-shadow: inset 0 -2px 0 var(--frame);
  color: var(--sub);
  font-family: var(--f-body);
  cursor: pointer;
  transition: box-shadow var(--fast) ease, background var(--fast) ease;
}
.slot:hover:not(.empty) {
  background: color-mix(in srgb, var(--tint) 6%, var(--win));
}
.slot[aria-pressed="true"] {
  box-shadow: inset 0 -2px 0 var(--frame), 0 0 0 2px var(--text);
}
.slot.empty {
  cursor: default;
  background: none;
  box-shadow: inset 0 0 0 1px var(--panel-line);
}
.slot img {
  grid-area: 1 / 1;
  width: 72%;
  height: 72%;
  object-fit: contain;
  image-rendering: pixelated;
}
.slot img.placeholder {
  opacity: 0.4;
  filter: grayscale(0.6);
}
.star {
  position: absolute;
  top: -6px;
  left: -4px;
  padding: 0 4px;
  background: var(--page);
  border-radius: 4px;
  color: var(--grade-unique);
  font-size: 10px;
  font-weight: 800;
  line-height: 14px;
}
.label {
  color: var(--faint);
  font-size: 9px;
  font-weight: 700;
  line-height: 1;
  white-space: nowrap;
}
</style>
