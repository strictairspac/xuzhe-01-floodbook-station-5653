<script setup lang="ts">
import { computed, ref } from 'vue'
import { exportHandoff } from '../core/exports'
import { meta, rowTime } from '../core/workspace'
import { useWorkspace, workspace } from '../store'
import ResultPanel from '../components/ResultPanel.vue'
import SectionHead from '../components/SectionHead.vue'

const app = useWorkspace()
const selected = ref('')
const note = ref('')
const error = ref('')
const run = computed(() => app.state.runs.find(row => row.id === selected.value) ?? app.state.runs[0])
const signed = computed(() => app.state.handoffs.find(item => item.runId === run.value?.id))
function choose(id: string) {
  selected.value = id
  note.value = ''
  error.value = ''
}
function recompute() {
  if (run.value) error.value = workspace.recompute(run.value.id)
}
</script>

<template>
  <main>
    <SectionHead :title="meta.modules[3]" hint="检查输入快照和演算结论，签发并导出交接凭证。" />
    <div v-if="run" class="work-grid">
      <div class="result-stack">
        <section class="panel"><h2>演算历史</h2><div class="run-list">
          <button v-for="row in app.state.runs" :key="row.id" class="run-choice" :aria-pressed="run.id === row.id" @click="choose(row.id)">
            <strong>{{ row.scenario }} <small v-if="row.stale" class="stale-flag">· 已失效</small></strong>
            <small>{{ rowTime(row.at) }} · {{ row.inputs.length }} 条输入</small>
          </button>
        </div></section>
        <section v-if="run.stale" class="panel stale-banner" role="alert">
          <h2>结论已失效</h2>
          <p>{{ run.stale.reason }}</p>
          <p class="muted">失效时间：{{ rowTime(run.stale.at) }}。下方仍可查看原区间与原结论，重算前不能签发。</p>
          <div class="actions">
            <AppButton primary :disabled="app.state.role === 'reader'" @click="recompute">按原输入重算</AppButton>
            <RouterLink class="app-link" to="/workbench">回到推演页补测</RouterLink>
          </div>
          <p v-if="error" class="feedback" role="alert">{{ error }}</p>
        </section>
        <section v-else class="panel">
          <div class="actions"><h2>交接凭证</h2><StatusPill :tone="signed ? 'good' : 'neutral'">{{ signed ? '已签发' : '待签发' }}</StatusPill></div>
          <p v-if="signed" class="signed-note">{{ signed.note }}<br /><small>{{ rowTime(signed.at) }}</small></p>
          <label v-else class="field"><span>交接说明</span><textarea v-model="note" rows="3" :disabled="app.state.role !== 'reviewer'" /></label>
          <div class="actions action-row">
            <AppButton v-if="!signed" primary :disabled="app.state.role !== 'reviewer'" @click="error = workspace.sign(run.id, note)">{{ meta.handoff }}</AppButton>
            <AppButton :disabled="!signed || app.state.role === 'reader'" @click="exportHandoff(run, signed)">导出凭证</AppButton>
          </div>
          <p v-if="error" class="feedback" role="alert">{{ error }}</p>
          <p v-if="!signed && app.state.role !== 'reviewer'">请切换到复核员签发。</p>
        </section>
      </div>
      <ResultPanel :result="run.result" :items="app.state.items" :can-supplement="false" />
    </div>
    <section v-else class="empty">暂无结果。<RouterLink class="app-link" to="/workbench">前往{{ meta.modules[2] }}</RouterLink></section>
  </main>
</template>

<style scoped>
.stale-flag { color: var(--warn); }
.stale-banner { border-color: var(--warn); }
.stale-banner h2 { color: var(--warn); }
</style>
