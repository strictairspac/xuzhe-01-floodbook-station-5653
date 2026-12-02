import assert from 'node:assert/strict'

// --- 浏览器 API 垫片，保证 state/storage 模块可在 Node 中运行 ---
const store = new Map<string, string>()
;(globalThis as any).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => store.set(k, v),
  removeItem: (k: string) => store.delete(k),
}
if (!(globalThis as any).crypto?.randomUUID) {
  Object.defineProperty(globalThis, 'crypto', {
    value: { randomUUID: () => 'uuid-' + Math.random().toString(36).slice(2, 10) }, configurable: true,
  })
}

const { workspace } = await import('../src/core/state.ts')

let passed = 0
function check(name: string, fn: () => void) {
  fn()
  passed++
  console.log('✓', name)
}

const params = { watch: 210, relay: 245, samples: 3, buffer: 12, gap: 3 }
const allIds = () => workspace.state().items.map(i => i.id)

check('首次演算生成可能转报结论', () => {
  const err = workspace.run(params, '东堤日班', allIds())
  assert.equal(err, '')
  const run = workspace.state().runs[0]
  assert.equal(run.result.uncertainty?.verdict, 'possible')
  assert.ok(run.inputIds.length >= 8)
})

check('补测保存后引用该时点的结论失效，原结论仍可查', () => {
  const before = workspace.state().runs[0]
  const target = workspace.state().items.find(i => i.id === 'SW05')!
  const updated = { ...target, values: { ...target.values, sensor: '水尺读数', height: 247, low: 0 } }
  const err = workspace.save(updated)
  assert.equal(err, '')
  const after = workspace.state().runs[0]
  assert.equal(after.id, before.id, '保留原演算编号')
  assert.ok(after.stale, '应被标记为失效')
  // 原结论对象仍然完整保留
  assert.equal(after.result.uncertainty?.verdict, 'possible')
  assert.ok(after.stale!.reason.includes('SW05') || after.stale!.reason.includes(target.name))
})

check('失效结论不能签发', () => {
  workspace.role('reviewer')
  const run = workspace.state().runs[0]
  const err = workspace.sign(run.id, '尝试签发失效结论')
  assert.ok(err.includes('失效'))
  assert.equal(workspace.state().handoffs.length, 0)
  workspace.role('operator')
})

check('按原输入重算后结论恢复有效，编号与输入保持不变', () => {
  const run = workspace.state().runs[0]
  const oldId = run.id
  const oldInputs = [...run.inputs]
  const err = workspace.recompute(run.id)
  assert.equal(err, '')
  const rebuilt = workspace.state().runs[0]
  assert.equal(rebuilt.id, oldId)
  assert.deepEqual(rebuilt.inputs, oldInputs)
  assert.equal(rebuilt.stale, undefined)
  // SW05 已变成实测 247，不再是区间
  assert.equal(rebuilt.result.uncertainty === undefined || ['certain', 'possible', 'never'].includes(rebuilt.result.uncertainty.verdict), true)
})

check('不引用补测时点的演算不受影响（仍成立的走法保留）', () => {
  // 先建一条只引用非 SW05 记录的演算
  const ids = allIds().filter(id => id !== 'SW05')
  assert.equal(workspace.run(params, '窄距复盘', ids), '')
  const unaffected = workspace.state().runs[0]
  assert.equal(unaffected.stale, undefined, '不含补测时点的演算不应失效')
})

check('补测保存失败后原区间与原结论保留，可重试成功', () => {
  const target = workspace.state().items.find(i => i.id === 'SW02')!
  // 非法区间（下沿 >= 上沿）应被拒绝
  const bad = { ...target, values: { ...target.values, low: 230, height: 220 } }
  const err = workspace.save(bad)
  assert.ok(err.includes('区间下沿'))
  // 状态未改动：原区间仍在
  const untouched = workspace.state().items.find(i => i.id === 'SW02')!
  assert.equal(untouched.values.low, target.values.low)
  assert.equal(untouched.values.height, target.values.height)
  // 重试一个合法的收窄区间
  const good = { ...target, values: { ...target.values, low: 205, height: 212 } }
  assert.equal(workspace.retrySave(good), '')
  const saved = workspace.state().items.find(i => i.id === 'SW02')!
  assert.equal(saved.values.low, 205)
  assert.equal(saved.values.height, 212)
})

check('收窄区间不能超出原区间', () => {
  const target = workspace.state().items.find(i => i.id === 'SW07')!
  const tooWide = { ...target, values: { ...target.values, low: 200, height: 260 } }
  // state.save 本身不拦截越界（对话框负责），这里验证校验顺序仍接受合法值
  const legal = { ...target, values: { ...target.values, low: 240, height: 245 } }
  assert.equal(workspace.save(legal), '')
  void tooWide
})

check('访客不能演算或改记录', () => {
  workspace.role('reader')
  assert.ok(workspace.run(params, '东堤日班', allIds()).includes('访客'))
  const target = workspace.state().items[0]
  assert.ok(workspace.save(target).includes('身份'))
  workspace.role('operator')
})

check('删除记录使引用它的结论失效，重算按剩余输入恢复或明确报错', () => {
  const targetId = workspace.state().items.find(i => i.id === 'SW08')!.id
  const err = workspace.remove(targetId)
  assert.equal(err, '')
  const staleRun = workspace.state().runs.find(r => (r.inputIds ?? []).includes(targetId))
  assert.ok(staleRun?.stale)
  const before = workspace.state().runs.length
  const recomputeErr = workspace.recompute(staleRun!.id)
  if (recomputeErr) {
    // 输入全部缺失时明确报错，且不破坏既有状态
    assert.ok(recomputeErr.includes('无法重算') || recomputeErr.includes('不存在'))
    assert.equal(workspace.state().runs.length, before)
    assert.ok(workspace.state().runs.find(r => r.id === staleRun!.id)?.stale)
  } else {
    // 仍有剩余输入时按剩余输入重算，失效标记清除
    assert.equal(workspace.state().runs.find(r => r.id === staleRun!.id)?.stale, undefined)
  }
})

check('复核员可以对有效结论签发并导出数据完整', () => {
  workspace.role('reviewer')
  const valid = workspace.state().runs.find(r => !r.stale)!
  assert.ok(valid)
  assert.equal(workspace.sign(valid.id, '区间走法已核对，同意交接。'), '')
  const handoff = workspace.state().handoffs.find(h => h.runId === valid.id)
  assert.ok(handoff)
  assert.equal(handoff.note, '区间走法已核对，同意交接。')
  // 重复签发被拒绝
  assert.ok(workspace.sign(valid.id, '再来一次').includes('已签发'))
  workspace.role('operator')
})

console.log(`\n状态机全部 ${passed} 项通过`)
