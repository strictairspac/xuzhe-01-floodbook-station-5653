<script setup lang="ts">
import type { Item, Uncertainty } from '../core/types'
import { numberLabel } from '../core/workspace'

const props = defineProps<{ uncertainty: Uncertainty; items?: Item[]; canSupplement?: boolean }>()
const emit = defineEmits<{ remeasure: [itemId: string] }>()

const toneClass = { certain: 'verdict-certain', possible: 'verdict-possible', never: 'verdict-never' }

function findItem(itemId: string) {
  return props.items?.find(item => item.id === itemId)
}
</script>

<template>
  <section class="panel verdict-panel" :data-testid="'verdict-' + uncertainty.verdict">
    <div class="verdict-head">
      <h2>区间推演结论</h2>
      <StatusPill :tone="uncertainty.verdict === 'never' ? 'good' : 'warn'">{{ uncertainty.verdictLabel }}</StatusPill>
    </div>
    <p>{{ uncertainty.reason }}</p>
    <p v-if="uncertainty.verdict === 'possible'" class="verdict-tip">值班员可从下方走法里挑选时点补测；补测收窄区间后，受影响的结论会失效重算，仍成立的走法继续保留。</p>
    <div v-if="uncertainty.walks.length" class="walk-grid">
      <article v-for="walk in uncertainty.walks" :key="walk.id" class="walk-card" :data-testid="'walk-' + walk.outcome">
        <header>
          <h3>{{ walk.label }}</h3>
          <StatusPill :tone="walk.outcome === 'relay' ? 'warn' : 'good'">
            {{ walk.outcome === 'relay' ? '达到转报' : '不会转报' }}
          </StatusPill>
        </header>
        <p class="walk-summary">
          <template v-if="walk.outcome === 'relay'">按顺序取以下数值即可走通转报；每行给出该区间「仍能转报的最小值」，补测不低于它就支持本走法。</template>
          <template v-else>按顺序取以下数值全程不会转报；每行给出「仍不转报的最大值」，补测不高于它就支持本走法。</template>
        </p>
        <ol class="walk-steps">
          <li v-for="(step, index) in walk.steps" :key="step.itemId" class="walk-step">
            <span class="walk-order">{{ index + 1 }}</span>
            <div class="walk-body">
              <strong>{{ step.name }}</strong>
              <small>原区间 {{ numberLabel(step.low) }}–{{ numberLabel(step.high) }} cm · 取 <em>{{ numberLabel(step.value) }} cm</em></small>
              <AppButton v-if="canSupplement && findItem(step.itemId)" class="small-button supplement-button"
                :aria-label="'补测 ' + step.name" @click="emit('remeasure', step.itemId)">选此时点补测</AppButton>
            </div>
          </li>
        </ol>
        <p v-if="!walk.steps.length" class="muted">本走法不需要任何区间取值即可成立。</p>
      </article>
    </div>
  </section>
</template>

<style scoped>
.verdict-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.verdict-tip { font-size: 13px; }
.walk-grid { display: grid; gap: 14px; margin-top: 12px; }
.walk-card { border: 1px solid var(--line); background: var(--bg); padding: 15px 16px; }
.walk-card header { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 6px; }
.walk-summary { font-size: 13px; margin-bottom: 10px; }
.walk-steps { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
.walk-step { display: flex; gap: 10px; align-items: start; }
.walk-order { flex: none; width: 22px; height: 22px; display: grid; place-items: center; background: var(--accent); color: var(--inverse); font: 600 12px var(--code); border-radius: 50%; }
.walk-step small { display: block; color: var(--muted); }
.walk-body { display: grid; gap: 5px; }
.supplement-button { justify-self: start; min-height: 28px; padding-inline: 9px !important; font-size: 12px !important; }
.walk-step em { font-style: normal; color: var(--accent); font-weight: 600; font-family: var(--code); }
</style>
