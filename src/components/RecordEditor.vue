<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { fields } from '../domain/records'
import type { Item } from '../core/types'
import FieldInput from './FieldInput.vue'

const props = defineProps<{ source: Item; onSave: (item: Item) => string; onRemove: (id: string) => string }>()
const emit = defineEmits<{ close: [] }>()
const item = ref({ ...props.source, values: { ...props.source.values } })
const confirm = ref(false)
const error = ref('')
const dialog = ref<HTMLElement>()
let previous: HTMLElement | null
const isImage = computed(() => item.value.values.sensor === '图像估读')
const editorFields = computed(() => fields.filter(field => field.key !== 'low' || isImage.value))
onMounted(() => {
  previous = document.activeElement as HTMLElement | null
  dialog.value?.querySelector('input')?.focus()
})
onBeforeUnmount(() => { previous?.focus() })
function finish(message: string) {
  if (message) error.value = message
  else emit('close')
}
function switchSensor(value: string) {
  item.value.values.sensor = value
  if (value === '水尺读数') item.value.values.low = 0
  else if (!Number.isFinite(Number(item.value.values.low)) || Number(item.value.values.low) === 0) item.value.values.low = ''
}
</script>

<template>
  <div class="edit-layer" @keydown.esc="$emit('close')">
    <section ref="dialog" class="edit-sheet" role="dialog" aria-modal="true" aria-labelledby="editor-heading">
      <div class="editor-title"><h2 id="editor-heading">{{ source.id ? '编辑记录' : '新增记录' }}</h2><AppButton @click="$emit('close')">关闭</AppButton></div>
      <form class="form-grid" novalidate @submit.prevent="finish(onSave(item))">
        <label class="field"><span>记录名称</span><input v-model="item.name" /></label>
        <label class="field"><span>记录分组</span><input v-model="item.group" /></label>
        <div class="form-grid compact"><FieldInput v-for="field in editorFields" :key="field.key" :field="field"
          :value="item.values[field.key] ?? ''" @change="field.key === 'sensor' ? switchSensor(String($event)) : (item.values[field.key] = $event)" /></div>
        <p v-if="isImage" class="range-hint">照片只能确认水位落在区间内：上沿填到「水尺高度/区间上沿」，下沿填到「区间下沿」。补测定值后可改回水尺读数。</p>
        <label class="field"><span>备注</span><textarea v-model="item.note" rows="2" /></label>
        <p v-if="error" class="feedback" role="alert">{{ error }}</p>
        <div class="actions action-row"><AppButton primary type="submit">保存记录</AppButton>
          <AppButton v-if="source.id" @click="confirm ? finish(onRemove(item.id)) : (confirm = true)">{{ confirm ? '确认删除' : '删除记录' }}</AppButton>
        </div>
      </form>
    </section>
  </div>
</template>
