import { fields, seedRecords } from '../domain/records'
import { controls } from '../domain/controls'
import { readState, writeState } from './storage'
import { createSnapshot } from './snapshots'
import { evaluate } from '../domain/analysis'
import { validateFields } from './validation'
import type { Item, Parameters, Role, State } from './types'

export function createWorkspace() {
  let current: State = readState() ?? { items: structuredClone(seedRecords), runs: [], handoffs: [], role: 'operator' }
  const observers = new Set<() => void>()

  function commit(next: State) {
    const error = writeState(next)
    if (!error) {
      current = next
      for (const refresh of observers) refresh()
    }
    return error
  }

  /** 补测收窄区间后，引用该时点的结论失效；不引用的走法和结论原样保留。 */
  function markStale(state: State, itemId: string, reason: string): State {
    let changed = false
    const runs = state.runs.map(run => {
      const inputIds = run.inputIds ?? run.inputs.map(entry => entry.split(' · ').pop() ?? '')
      if (run.stale || !inputIds.includes(itemId)) return run
      changed = true
      return { ...run, inputIds, stale: { reason, at: new Date().toISOString() } }
    })
    return changed ? { ...state, runs } : state
  }

  return {
    state: () => current,
    subscribe(refresh: () => void) {
      observers.add(refresh)
      return () => { observers.delete(refresh) }
    },
    role(role: Role) { return commit({ ...current, role }) },
    save(source: Item) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      const item = { ...source, name: source.name.trim(), group: source.group.trim(), values: { ...source.values } }
      if (!item.name || !item.group) return '请填写记录名称和分组。'
      const error = validateFields(fields, item.values)
      if (error) return error
      if (item.values.sensor === '图像估读') {
        const low = Number(item.values.low)
        const high = Number(item.values.height)
        if (!Number.isFinite(low)) return '图像估读只能确认水位区间，请填写区间下沿。'
        if (low >= high) return '区间下沿必须低于区间上沿。'
      } else {
        item.values.low = 0
      }
      const existed = current.items.some(existing => existing.id === item.id)
      let next: State
      if (!item.id) {
        next = { ...current, items: [...current.items, { ...item, id: crypto.randomUUID() }] }
      } else {
        next = { ...current, items: current.items.map(existing => existing.id === item.id ? item : existing) }
      }
      if (existed) next = markStale(next, item.id, `「${item.name}」已补测或改动，原结论失效，请重新演算。`)
      return commit(next)
    },
    remove(id: string) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      const target = current.items.find(item => item.id === id)
      let next: State = { ...current, items: current.items.filter(item => item.id !== id) }
      if (target) next = markStale(next, id, `「${target.name}」已删除，原结论失效，请重新演算。`)
      return commit(next)
    },
    run(parameters: Parameters, scenario: string, selected: string[]) {
      if (current.role === 'reader') return '访客仅可查看已有结论。'
      const items = current.items.filter(item => selected.includes(item.id))
      if (!items.length) return '请至少选择一条记录。'
      const error = validateFields(controls, parameters)
      if (error) return error
      try {
        const run = createSnapshot(items, parameters, scenario)
        return commit({ ...current, runs: [run, ...current.runs] })
      } catch {
        return '演算未完成，请检查当前输入和参数。'
      }
    },
    /** 失效结论按原输入与参数重算，保留原编号、时间和已签发凭证。 */
    recompute(runId: string) {
      const run = current.runs.find(row => row.id === runId)
      if (!run) return '这份演算记录已经不存在。'
      if (!run.stale) return ''
      const inputIds = run.inputIds ?? run.inputs.map(entry => entry.split(' · ').pop() ?? '')
      const items = current.items.filter(item => inputIds.includes(item.id))
      if (!items.length) return '原输入记录已不存在，无法重算。'
      const rebuilt = {
        ...run,
        inputIds,
        inputs: items.map(item => item.name + ' · ' + item.id),
        result: evaluate(items, run.parameters),
        stale: undefined,
      }
      return commit({ ...current, runs: current.runs.map(row => (row.id === runId ? rebuilt : row)) })
    },
    /** 补测保存失败后可重试；重试前原区间和原结论仍保留在状态里。 */
    retrySave(source: Item) {
      return this.save(source)
    },
    sign(runId: string, note: string) {
      if (current.role !== 'reviewer') return '请切换到复核员后签发。'
      if (!note.trim()) return '请填写交接说明。'
      if (!current.runs.some(run => run.id === runId)) return '这份演算记录已经不存在。'
      if (current.runs.find(run => run.id === runId)?.stale) return '结论已因补测失效，请先重新演算再签发。'
      if (current.handoffs.some(handoff => handoff.runId === runId)) return '这份记录已签发。'
      const handoffs = [{ runId, at: new Date().toISOString(), note: note.trim() }, ...current.handoffs]
      return commit({ ...current, handoffs })
    },
  }
}

export const workspace = createWorkspace()
