<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import type { Item } from '../core/types'
import { numberLabel } from '../core/workspace'

const props = defineProps<{ source: Item; onSave: (item: Item) => string }>()
const emit = defineEmits<{ close: [] }>()
const dialog = ref<HTMLElement>()
let previous: HTMLElement | null
const mode = ref<'band' | 'point'>(props.source.values.sensor === '图像估读' ? 'band' : 'point')
const low = ref<number | ''>(Number(props.source.values.low) || '')
const high = ref<number | ''>(Number(props.source.values.height) || '')
const point = ref<number | ''>(Number(props.source.values.height) || '')
const error = ref('')
const saving = ref(false)
const originalLow = computed(() => Number(props.source.values.low))
const originalHigh = computed(() => Number(props.source.values.height))
const isInterval = computed(() => props.source.values.sensor === '图像估读')

onMounted(() => {
  previous = document.activeElement as HTMLElement | null
  dialog.value?.querySelector('input')?.focus()
})
onBeforeUnmount(() => { previous?.focus() })

function buildItem(): Item {
  if (mode.value === 'point') {
    return { ...props.source, values: { ...props.source.values, sensor: '水尺读数', height: Number(point.value), low: 0 } }
  }
  return {
    ...props.source,
    values: { ...props.source.values, sensor: '图像估读', height: Number(high.value), low: Number(low.value) },
    note: props.source.note,
  }
}

/** 保存失败时弹窗保留原区间，错误内联展示，可直接重试；状态未改动，原结论仍可查。 */
function save() {
  error.value = ''
  if (mode.value === 'point') {
    if (!Number.isFinite(Number(point.value))) { error.value = '请填写补测的实测水位。'; return }
  } else {
    if (!Number.isFinite(Number(low.value)) || !Number.isFinite(Number(high.value))) { error.value = '请完整填写收窄后的区间上下沿。'; return }
    if (Number(low.value) >= Number(high.value)) { error.value = '区间下沿必须低于区间上沿。'; return }
    if (Number(low.value) < originalLow.value || Number(high.value) > originalHigh.value) {
      error.value = '补测只能收窄区间，不能超出原区间。'
      return
    }
  }
  saving.value = true
  const message = props.onSave(buildItem())
  saving.value = false
  if (message) error.value = message
  else emit('close')
}
</script>

<template>
  <div class="edit-layer" @keydown.esc="$emit('close')">
    <section ref="dialog" class="edit-sheet supplement" role="dialog" aria-modal="true" aria-labelledby="supplement-heading">
      <div class="editor-title"><h2 id="supplement-heading">补测时点</h2><AppButton @click="$emit('close')">关闭</AppButton></div>
      <dl class="origin-card">
        <dt>{{ source.name }} · +{{ source.values.minute }} min</dt>
        <dd v-if="isInterval">原区间 <strong>{{ numberLabel(originalLow) }}–{{ numberLabel(originalHigh) }} cm</strong>（图像估读）</dd>
        <dd v-else>原实测值 <strong>{{ numberLabel(originalHigh) }} cm</strong>（水尺读数）</dd>
      </dl>
      <fieldset class="supplement-mode">
        <legend>补测方式</legend>
        <label v-if="isInterval"><input type="radio" value="band" v-model="mode" />收窄区间（仍为图像估读）</label>
        <label><input type="radio" value="point" v-model="mode" />现场定值（改回水尺读数）</label>
      </fieldset>
      <form class="form-grid" novalidate @submit.prevent="save">
        <template v-if="mode === 'band'">
          <label class="field"><span>新区间下沿<small>cm · 不低于原下沿 {{ numberLabel(originalLow) }}</small></span>
            <input v-model="low" type="number" inputmode="decimal" /></label>
          <label class="field"><span>新区间上沿<small>cm · 不高于原上沿 {{ numberLabel(originalHigh) }}</small></span>
            <input v-model="high" type="number" inputmode="decimal" /></label>
        </template>
        <label v-else class="field"><span>实测水位<small>cm</small></span>
          <input v-model="point" type="number" inputmode="decimal" /></label>
        <p v-if="error" class="feedback" role="alert">{{ error }}</p>
        <p class="muted retry-hint">保存失败不会改动原区间和原结论，修正后可直接重试。</p>
        <div class="actions action-row">
          <AppButton primary type="submit" :disabled="saving">{{ saving ? '保存中…' : '保存补测' }}</AppButton>
          <AppButton type="button" @click="$emit('close')">取消</AppButton>
        </div>
      </form>
    </section>
  </div>
</template>

<style scoped>
.supplement { max-width: 480px; }
.origin-card { margin: 0 0 16px; padding: 13px 15px; background: var(--panel-strong); display: grid; gap: 4px; }
.origin-card dt { font-weight: 600; }
.origin-card dd { margin: 0; color: var(--muted); font-size: 13px; }
.origin-card strong { color: var(--accent); font-family: var(--code); }
.supplement-mode { border: 1px solid var(--line); padding: 10px 13px; margin: 0 0 14px; display: grid; gap: 7px; }
.supplement-mode legend { padding: 0 5px; font-size: 13px; color: var(--muted); }
.supplement-mode label { display: flex; gap: 8px; align-items: center; font-size: 14px; }
.retry-hint { font-size: 12px; margin: 0; }
</style>
