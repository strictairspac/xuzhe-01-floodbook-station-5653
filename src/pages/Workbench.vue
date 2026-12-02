<script setup lang="ts">
import { computed, ref } from 'vue'
import { meta, rowTime } from '../core/workspace'
import { controls, scenarios } from '../domain/controls'
import { useWorkspace, workspace } from '../store'
import type { Item } from '../core/types'
import FieldInput from '../components/FieldInput.vue'
import ResultPanel from '../components/ResultPanel.vue'
import ScenarioPicker from '../components/ScenarioPicker.vue'
import SectionHead from '../components/SectionHead.vue'
import SupplementDialog from '../components/SupplementDialog.vue'

const app = useWorkspace()
const scenarioIndex = ref(0)
const values = ref({ ...scenarios[0].values })
const excluded = ref<string[]>([])
const error = ref('')
const supplement = ref<Item>()
const recomputeError = ref('')
const run = computed(() => app.state.runs[0])
const stale = computed(() => run.value?.stale)
const canSupplement = computed(() => app.state.role !== 'reader')

function choose(index: number) {
  scenarioIndex.value = index
  values.value = { ...scenarios[index].values }
  error.value = ''
}
function toggle(id: string) {
  excluded.value = excluded.value.includes(id) ? excluded.value.filter(value => value !== id) : [...excluded.value, id]
}
function submit() {
  const selected = app.state.items.filter(item => !excluded.value.includes(item.id)).map(item => item.id)
  error.value = workspace.run(values.value, scenarios[scenarioIndex.value].name, selected)
}
function openSupplement(itemId: string) {
  const target = app.state.items.find(item => item.id === itemId)
  if (target) supplement.value = target
}
function saveSupplement(item: Item) {
  const message = workspace.save(item)
  if (!message) supplement.value = undefined
  return message
}
function recompute() {
  if (!run.value) return
  recomputeError.value = workspace.recompute(run.value.id)
}
</script>

<template>
  <main>
    <SectionHead :title="meta.modules[2]" hint="选择方案与输入记录，生成可以复核的结果。图像估读只给区间时，会给出一定转报、可能转报和不会转报的区分。" />
    <div class="work-grid">
      <form class="panel" novalidate @submit.prevent="submit">
        <h2>演算方案</h2><ScenarioPicker :active="scenarioIndex" @choose="choose" />
        <div class="form-grid compact">
          <FieldInput v-for="field in controls" :key="field.key" :field="field" :value="values[field.key] ?? ''"
            @change="values[field.key] = $event" />
        </div>
        <fieldset class="checklist"><legend>输入记录</legend>
          <label v-for="item in app.state.items" :key="item.id">
            <input type="checkbox" :checked="!excluded.includes(item.id)" @change="toggle(item.id)" />
            {{ item.name }}
            <small v-if="item.values.sensor === '图像估读'" class="band-tag">区间 {{ item.values.low }}–{{ item.values.height }}</small>
          </label>
        </fieldset>
        <div class="actions"><AppButton primary type="submit" :disabled="app.state.role === 'reader'">{{ meta.action }}</AppButton>
          <RouterLink v-if="run" class="app-link" to="/handoff">转到{{ meta.modules[3] }}</RouterLink>
        </div>
        <p v-if="error" class="feedback" role="alert">{{ error }}</p>
      </form>
      <div class="result-stack">
        <section v-if="stale" class="panel stale-banner" role="alert">
          <h2>结论已失效，等待重算</h2>
          <p>{{ stale.reason }}</p>
          <p class="muted">失效时间：{{ rowTime(stale.at) }}。原区间和原结论仍保留在下方，直到重算成功。</p>
          <div class="actions">
            <AppButton primary :disabled="app.state.role === 'reader'" @click="recompute">按原输入重算</AppButton>
            <RouterLink class="app-link" to="/records">去记录页核对补测</RouterLink>
          </div>
          <p v-if="recomputeError" class="feedback" role="alert">{{ recomputeError }}</p>
        </section>
        <ResultPanel v-if="run" :result="run.result" :items="app.state.items" :can-supplement="canSupplement"
          @remeasure="openSupplement" />
        <section v-else class="panel"><h2>等待演算</h2><p>{{ meta.method }}</p></section>
      </div>
    </div>
    <SupplementDialog v-if="supplement" :source="supplement" :on-save="saveSupplement" @close="supplement = undefined" />
  </main>
</template>

<style scoped>
.band-tag { color: var(--warn); font-size: 12px; margin-left: 4px; }
.stale-banner { border-color: var(--warn); }
.stale-banner h2 { color: var(--warn); }
</style>
