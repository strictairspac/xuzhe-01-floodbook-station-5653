import assert from 'node:assert/strict'
import { evaluate } from '../src/domain/analysis.ts'
import type { Item, Parameters } from '../src/core/types.ts'

let id = 0
function rec(minute: number, height: number, sensor: '水尺读数' | '图像估读' = '水尺读数', low = 0): Item {
  id += 1
  return { id: `T${id}`, name: `测点${id}`, group: '东堤水尺', values: { minute, height, low, sensor }, note: '' }
}
function band(minute: number, low: number, high: number): Item {
  return rec(minute, high, '图像估读', low)
}
const base: Parameters = { watch: 210, relay: 245, samples: 3, buffer: 12, gap: 3 }
let passed = 0
function check(name: string, fn: () => void) {
  fn()
  passed += 1
  console.log('✓', name)
}

/** 用走法取值替换区间后独立回放，验证声称的结果确实成立。 */
function replay(items: Item[], p: Parameters, walk: { steps: { itemId: string; value: number }[] }) {
  const byId = new Map(walk.steps.map(step => [step.itemId, step.value]))
  const concrete = items.map(item =>
    byId.has(item.id)
      ? { ...item, values: { ...item.values, height: byId.get(item.id)!, low: 0, sensor: '水尺读数' } }
      : item,
  )
  const r = evaluate(concrete, p)
  const reached = r.findings.some(f => f.title.includes('转报'))
  return reached
}

// 1. 纯实测点：没有区间，不产生 uncertainty
check('纯实测点不产生区间结论', () => {
  const r = evaluate([rec(0, 188), rec(2, 211), rec(4, 220)], base)
  assert.equal(r.uncertainty, undefined)
})

// 2. 一定转报：所有区间下沿都满足连续转报（不存在可避免转报的取值）
check('一定转报：全部区间下沿仍满足连续转报', () => {
  const items = [band(0, 246, 260), band(2, 246, 260), band(4, 247, 270)]
  const r = evaluate(items, base)
  assert.equal(r.uncertainty?.verdict, 'certain')
  assert.equal(r.uncertainty?.verdictLabel, '一定转报')
  // 只有转报走法，没有不转报走法
  assert.deepEqual(r.uncertainty!.walks.map(w => w.outcome), ['relay'])
  const walk = r.uncertainty!.walks[0]
  for (const step of walk.steps) {
    assert.ok(step.value >= step.low && step.value <= step.high, '取值必须落在原区间内')
    assert.ok(step.value >= 245, '转报走法取值应达到转报线')
  }
  // 取的是仍能转报的最小值（转报线 245 落在区间内）
  assert.equal(walk.steps[0].value, 246)
  assert.equal(replay(items, base, walk), true)
})

// 2b. 固定实测点本身已锁定转报，区间无法改变结论，同样判一定转报
check('一定转报：实测点已锁定连续转报', () => {
  const items = [rec(0, 246), rec(2, 247), band(4, 246, 260)]
  const r = evaluate(items, base)
  assert.equal(r.uncertainty?.verdict, 'certain')
})

// 3. 不会转报：区间上沿全部低于转报线，且实测低值必然打断连续计数
check('不会转报：区间上沿全取仍达不到连续转报', () => {
  const items = [rec(0, 200), band(2, 230, 244), rec(4, 205), band(6, 235, 244), rec(8, 205), band(10, 240, 244)]
  const r = evaluate(items, base)
  assert.equal(r.uncertainty?.verdict, 'never')
  assert.equal(r.uncertainty?.verdictLabel, '不会转报')
  assert.deepEqual(r.uncertainty!.walks.map(w => w.outcome), ['no-relay'])
  const walk = r.uncertainty!.walks[0]
  for (const step of walk.steps) {
    assert.ok(step.value >= step.low && step.value <= step.high)
    assert.ok(step.value < 245)
  }
  assert.equal(replay(items, base, walk), false)
})

// 3b. 不会转报：连续笔数天然不足（区间数和点数都不够 samples）
check('不会转报：样点笔数不足连续采样数', () => {
  const r = evaluate([rec(0, 246), band(2, 246, 260)], base)
  assert.equal(r.uncertainty?.verdict, 'never')
})

// 4. 可能转报：两种走法都存在，各自走得通
check('可能转报：两条走法都能走通', () => {
  const items = [
    rec(0, 188), band(2, 198, 215), rec(4, 207), rec(6, 222),
    band(8, 240, 250), rec(10, 252), band(12, 236, 248), rec(14, 205),
  ]
  const r = evaluate(items, base)
  assert.equal(r.uncertainty?.verdict, 'possible')
  const outcomes = r.uncertainty!.walks.map(w => w.outcome).sort()
  assert.deepEqual(outcomes, ['no-relay', 'relay'])
  const relay = r.uncertainty!.walks.find(w => w.outcome === 'relay')!
  const noRelay = r.uncertainty!.walks.find(w => w.outcome === 'no-relay')!
  assert.ok(relay.steps.length >= 1 && noRelay.steps.length >= 1)
  for (const step of [...relay.steps, ...noRelay.steps]) {
    assert.ok(step.value >= step.low && step.value <= step.high, '走法取值落在区间内')
  }
  // 独立回放：两条走法必须真的导致相反的转报结果
  assert.equal(replay(items, base, relay), true, '转报走法回放应达到转报')
  assert.equal(replay(items, base, noRelay), false, '不转报走法回放应全程不转报')
  // 每条走法的取值都必须落在原区间内，且两条走法确实导致相反结果
  const minute8 = items.find(item => item.values.minute === 8)!
  const relaySW05 = relay.steps.find(s => s.itemId === minute8.id)
  const noRelaySW05 = noRelay.steps.find(s => s.itemId === minute8.id)
  assert.ok(relaySW05 && relaySW05.value >= 245, '转报走法在该点取值必须达到转报线')
  assert.ok(noRelaySW05, '不转报走法包含该区间时点')
  assert.ok(relay.steps.every(s => s.value <= s.high))
  assert.ok(noRelay.steps.every(s => s.value >= s.low))
})

// 5. 断档清零：断档后前面的连续计数不跨段
check('断档照常清零：断档隔开的样点无法累计连续笔数', () => {
  // gap=3，+0 与 +6 间隔 6 分钟断档；每段最多 2 笔 >= relay，达不到 samples=3
  const items = [rec(0, 246), rec(2, 247), rec(6, 248), rec(8, 249)]
  const r = evaluate(items, base)
  assert.equal(r.uncertainty, undefined)
  assert.ok(r.summary.includes('重置连续读数 1 次'))
  assert.equal(r.metrics[0].detail, '分成 2 段，重复时点优先保留水尺读数')
})

// 6. 区间 + 断档：单段内不足连续笔数，即使全取高也不会转报
check('区间跨断档时按段判定，不跨段累计', () => {
  const items = [band(0, 246, 260), band(2, 246, 260), band(6, 246, 260), band(8, 246, 260)]
  const r = evaluate(items, base)
  assert.equal(r.uncertainty?.verdict, 'never')
  assert.equal(r.metrics[0].detail, '分成 2 段，重复时点优先保留水尺读数')
})

// 7. 走法取值顺序与观测分钟顺序一致
check('走法步骤按观测分钟排序', () => {
  const items = [band(8, 240, 250), rec(0, 188), rec(10, 252), band(2, 198, 215), band(12, 236, 248)]
  const minuteOf = (itemId: string) => Number(items.find(item => item.id === itemId)!.values.minute)
  const r = evaluate(items, base)
  for (const walk of r.uncertainty!.walks) {
    const minutes = walk.steps.map(s => minuteOf(s.itemId))
    assert.deepEqual(minutes, [...minutes].sort((a, b) => a - b))
  }
})

// 8. 补测收窄后重新推演：可能 -> 一定/不会
check('补测收窄为实测后结论可变为一定转报', () => {
  const items = [
    rec(0, 188), band(2, 198, 215), rec(4, 207), rec(6, 222),
    band(8, 240, 250), rec(10, 252), band(12, 236, 248), rec(14, 205),
  ]
  const before = evaluate(items, base)
  assert.equal(before.uncertainty?.verdict, 'possible')
  // 把三个区间都补测为支持转报的实测值
  const narrowed = items.map(item =>
    item.values.sensor === '图像估读'
      ? { ...item, values: { ...item.values, sensor: '水尺读数', low: 0, height: 247 } }
      : item,
  )
  const after = evaluate(narrowed, base)
  assert.equal(after.uncertainty, undefined)
  assert.ok(after.findings.some(f => f.title.includes('转报')))
})

check('补测收窄区间（仍是图像估读）可把可能变为不会转报', () => {
  const items = [
    rec(0, 188), band(2, 198, 215), rec(4, 207), rec(6, 222),
    band(8, 240, 250), rec(10, 252), band(12, 236, 248), rec(14, 205),
  ]
  const narrowed = items.map(item =>
    item.values.minute === 8
      ? { ...item, values: { ...item.values, low: 240, height: 244 } }
      : item.values.minute === 12
        ? { ...item, values: { ...item.values, low: 236, height: 244 } }
        : item,
  )
  const r = evaluate(narrowed, base)
  assert.equal(r.uncertainty?.verdict, 'never')
})

// 9. 窄距复盘方案（samples=2）
check('窄距复盘方案下区间结论仍然成立', () => {
  const narrow: Parameters = { watch: 208, relay: 246, samples: 2, buffer: 3, gap: 3 }
  const items = [
    rec(0, 188), band(2, 198, 215), rec(4, 207), rec(6, 222),
    band(8, 240, 250), rec(10, 252), band(12, 236, 248), rec(14, 205),
  ]
  const r = evaluate(items, narrow)
  assert.ok(['certain', 'possible', 'never'].includes(r.uncertainty!.verdict))
  for (const walk of r.uncertainty!.walks) {
    for (const step of walk.steps) assert.ok(step.value >= step.low && step.value <= step.high)
    assert.equal(replay(items, narrow, walk), walk.outcome === 'relay')
  }
})

// 10. 非法参数保护
check('参数非法时返回提示而不是抛错', () => {
  const r = evaluate([band(0, 200, 260)], { watch: 300, relay: 200, samples: 3, buffer: 12, gap: 3 })
  assert.equal(r.headline, '请复核演练线设置')
})

// 11. 重复时点水尺读数优先
check('重复时点优先保留水尺读数，区间不覆盖实测', () => {
  const items = [band(2, 200, 260), rec(2, 230)]
  const r = evaluate(items, base)
  assert.equal(r.uncertainty, undefined)
  assert.equal(r.metrics[0].value, '1')
})

// 12. 指标包含区间数量
check('指标条展示区间读数笔数', () => {
  const r = evaluate([rec(0, 200), band(2, 210, 230), band(4, 220, 240)], base)
  assert.equal(r.metrics.find(m => m.label === '区间读数')?.value, '2 笔')
})

console.log(`\n全部 ${passed} 项通过`)
