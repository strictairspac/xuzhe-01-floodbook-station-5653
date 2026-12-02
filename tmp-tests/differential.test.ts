import assert from 'node:assert/strict'
import { evaluate } from '../src/domain/analysis.ts'
import type { Item, Parameters } from '../src/core/types.ts'

const p: Parameters = { watch: 210, relay: 245, samples: 3, buffer: 12, gap: 3 }
let id = 0
function point(minute: number, height: number): Item {
  id += 1
  return { id: `P${id}`, name: `p${id}`, group: 'g', values: { minute, height, low: 0, sensor: '水尺读数' }, note: '' }
}
function band(minute: number, low: number, high: number): Item {
  id += 1
  return { id: `B${id}`, name: `b${id}`, group: 'g', values: { minute, height: high, low, sensor: '图像估读' }, note: '' }
}

/** 暴力枚举所有区间取值组合，判定是否存在转报/不转报赋值。 */
function bruteForce(items: Item[]) {
  const bands = items.filter(item => item.values.sensor === '图像估读')
  const combos: number[][] = [[]]
  for (const b of bands) {
    const lo = Number(b.values.low)
    const hi = Number(b.values.height)
    const choices = [lo, Math.floor((lo + hi) / 2), hi]
    const next: number[][] = []
    for (const combo of combos) for (const choice of choices) next.push([...combo, choice])
    combos.length = 0
    combos.push(...next)
  }
  let canRelay = false
  let canAvoid = false
  for (const combo of combos) {
    const concrete = items.map((item, i) => {
      const bandIndex = bands.indexOf(item)
      if (bandIndex < 0) return item
      return { ...item, values: { ...item.values, sensor: '水尺读数', low: 0, height: combo[bandIndex] } }
    })
    const reached = evaluate(concrete, p).findings.some(f => f.title.includes('转报'))
    if (reached) canRelay = true
    else canAvoid = true
  }
  return { canRelay, canAvoid }
}

const scenarios: Item[][] = []
// 随机生成 60 个场景：3-6 个时点，分钟 0-12，随机点/区间
let seed = 42
const rand = () => {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff
  return seed / 0x7fffffff
}
for (let s = 0; s < 60; s++) {
  const count = 3 + Math.floor(rand() * 4)
  const items: Item[] = []
  let minute = 0
  for (let i = 0; i < count; i++) {
    minute += 1 + Math.floor(rand() * 3)
    if (rand() > 0.5) {
      const low = 190 + Math.floor(rand() * 60)
      const high = low + 2 + Math.floor(rand() * 25)
      items.push(band(minute, low, high))
    } else {
      items.push(point(minute, 180 + Math.floor(rand() * 90)))
    }
  }
  scenarios.push(items)
}
// 加上几个手工边界场景
scenarios.push([band(0, 246, 260), band(2, 246, 260), band(4, 247, 270)])
scenarios.push([point(0, 246), point(2, 247), band(4, 246, 260)])
scenarios.push([point(0, 200), band(2, 230, 244), point(4, 205), band(6, 235, 244)])

let checked = 0
for (const items of scenarios) {
  if (!items.some(item => item.values.sensor === '图像估读')) continue
  const r = evaluate(items, p)
  const brute = bruteForce(items)
  const expected = brute.canRelay && brute.canAvoid ? 'possible' : brute.canRelay ? 'certain' : 'never'
  assert.equal(r.uncertainty?.verdict, expected,
    `场景 ${checked} 判定不一致：DFS=${r.uncertainty?.verdict} 暴力=${expected}，数据=${JSON.stringify(items.map(i => i.values))}`)
  // 每条走法都要能独立回放验证
  for (const walk of r.uncertainty!.walks) {
    const byId = new Map(walk.steps.map(step => [step.itemId, step.value]))
    const concrete = items.map(item => byId.has(item.id)
      ? { ...item, values: { ...item.values, sensor: '水尺读数', low: 0, height: byId.get(item.id)! } }
      : item)
    const reached = evaluate(concrete, p).findings.some(f => f.title.includes('转报'))
    assert.equal(reached, walk.outcome === 'relay', `走法 ${walk.id} 回放结果与声称不符`)
  }
  checked++
}
console.log(`差分测试 ${checked} 个随机/边界场景全部与暴力枚举一致，走法回放全部成立`)
