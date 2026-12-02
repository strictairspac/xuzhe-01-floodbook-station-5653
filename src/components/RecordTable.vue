<script setup lang="ts">
import type { Field, Item } from '../core/types'
defineProps<{ items: Item[]; fields: Field[]; editable: boolean }>()
defineEmits<{ edit: [item: Item] }>()

function display(item: Item, key: string) {
  if (key === 'height' && item.values.sensor === '图像估读') {
    return `${item.values.low}–${item.values.height} cm`
  }
  if (key === 'low') return item.values.sensor === '图像估读' ? '区间估读' : '—'
  return item.values[key]
}
</script>

<template>
  <div v-if="!items.length" class="empty">没有符合条件的记录。请调整搜索或分组。</div>
  <div v-else class="table-scroll"><table aria-label="业务记录">
    <thead><tr><th scope="col">记录名称</th><th scope="col">分组</th>
      <th v-for="field in fields.filter(row => row.key !== 'low')" :key="field.key" scope="col">{{ field.label }} <small v-if="field.unit">{{ field.unit }}</small></th>
      <th scope="col">备注</th><th v-if="editable" scope="col">操作</th>
    </tr></thead>
    <tbody><tr v-for="item in items" :key="item.id"><th scope="row">{{ item.name }}</th><td>{{ item.group }}</td>
      <td v-for="field in fields.filter(row => row.key !== 'low')" :key="field.key">
        <span :class="{ 'band-value': item.values.sensor === '图像估读' && field.key === 'height' }">{{ display(item, field.key) }}</span>
      </td><td>{{ item.note || '—' }}</td>
      <td v-if="editable"><AppButton class="small-button" :aria-label="'编辑 ' + item.name" @click="$emit('edit', item)">编辑</AppButton></td>
    </tr></tbody>
  </table></div>
</template>
