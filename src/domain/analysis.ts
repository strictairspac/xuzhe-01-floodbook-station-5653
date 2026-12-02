import type { Finding, Interval, Item, Parameters, Result, Uncertainty, Verdict, Walk, WalkStep } from '../core/types'

const stages = ['平稳', '关注', '转报'] as const
const verdictLabels: Record<Verdict, string> = { certain: '一定转报', possible: '可能转报', never: '不会转报' }

type Prepared = {
  minute: number
  item: Item
  point?: number
  band?: { low: number; high: number }
}

/** 合并重复时点（水尺读数优先），并把图像估读整理成区间。 */
function prepare(items: Item[]): Prepared[] {
  const byMinute = new Map<number, Item>()
  for (const item of items) {
    const minute = Number(item.values.minute)
    if (!Number.isFinite(minute)) continue
    const previous = byMinute.get(minute)
    if (!previous || item.values.sensor === '水尺读数' || previous.values.sensor !== '水尺读数') {
      byMinute.set(minute, item)
    }
  }
  return [...byMinute]
    .sort(([left], [right]) => left - right)
    .map(([minute, item]) => {
      const height = Number(item.values.height)
      const low = Number(item.values.low)
      const high = Number(item.values.height)
      if (item.values.sensor === '图像估读' && Number.isFinite(low) && Number.isFinite(high) && low < high) {
        return { minute, item, band: { low: Math.min(low, high), high: Math.max(low, high) } }
      }
      return { minute, item, point: Number.isFinite(height) ? height : undefined }
    })
    .filter(row => row.point !== undefined || row.band !== undefined)
}

/** 断档照常清零：按连贯间隔把读数切成若干连续段。 */
function segments(rows: Prepared[], gap: number) {
  const groups: Prepared[][] = []
  let current: Prepared[] = []
  let previousMinute = -Infinity
  for (const row of rows) {
    if (current.length && row.minute - previousMinute > gap) groups.push(current), (current = [])
    current.push(row)
    previousMinute = row.minute
  }
  if (current.length) groups.push(current)
  return groups
}

type Counter = { aboveWatch: number; aboveRelay: number; belowWatch: number; belowRelay: number }

function counterAt(height: number, p: Parameters, counter: Counter): Counter {
  const watch = Number(p.watch)
  const relay = Number(p.relay)
  const buffer = Number(p.buffer)
  return {
    aboveWatch: height >= watch ? counter.aboveWatch + 1 : 0,
    aboveRelay: height >= relay ? counter.aboveRelay + 1 : 0,
    belowWatch: height < watch - buffer ? counter.belowWatch + 1 : 0,
    belowRelay: height < relay - buffer ? counter.belowRelay + 1 : 0,
  }
}

function stageAfter(stage: number, counter: Counter, samples: number) {
  if (counter.aboveRelay >= samples) return 2
  if (stage < 2 && counter.aboveWatch >= samples) return 1
  if (counter.belowWatch >= samples) return 0
  if (stage === 2 && counter.belowRelay >= samples) return 1
  return stage
}

function baseEval(rows: Prepared[], p: Parameters) {
  const samples = Number(p.samples)
  const gap = Number(p.gap)
  let stage = 0
  let restarts = 0
  let previousMinute = -Infinity
  let counter: Counter = { aboveWatch: 0, aboveRelay: 0, belowWatch: 0, belowRelay: 0 }
  const findings: Finding[] = []
  for (const row of rows) {
    if (previousMinute !== -Infinity && row.minute - previousMinute > gap) {
      counter = { aboveWatch: 0, aboveRelay: 0, belowWatch: 0, belowRelay: 0 }
      restarts++
    }
    previousMinute = row.minute
    const height = row.point ?? (row.band!.low + row.band!.high) / 2
    counter = counterAt(height, p, counter)
    const next = stageAfter(stage, counter, samples)
    if (next !== stage) {
      findings.push({
        id: row.item.id, title: `${stages[stage]} → ${stages[next]}`,
        detail: `${row.item.name}在 +${row.minute} 分钟满足连续 ${samples} 笔演练条件。`,
        value: `${height} cm`, tone: next > stage ? 'warn' : 'good',
      })
      stage = next
    }
  }
  return { stage, restarts, findings }
}

/**
 * 区间走法的精确求解：对每个区间按观测顺序回溯取值，复用同一台阶段机。
 * 转报走法按「仍能转报的最小值」升序试探；不转报走法按「仍不转报的最大值」降序试探。
 * 断档由阶段机内部清零，回溯会恢复计数器和阶段，因此每条走法都保证能走通。
 */
function candidateValues(row: Prepared, p: Parameters, wantRelay: boolean): number[] {
  if (row.point !== undefined) return [row.point]
  const band = row.band!
  const watch = Number(p.watch)
  const relay = Number(p.relay)
  const buffer = Number(p.buffer)
  const raw = wantRelay
    ? [band.low, watch - buffer, watch, relay, band.high]
    : [band.high, relay - 1, relay, watch, watch - buffer - 1, band.low]
  const inside = raw.filter(v => Number.isFinite(v) && v >= band.low && v <= band.high)
  return [...new Set(inside)].sort((a, b) => (wantRelay ? a - b : b - a))
}

function searchWalk(rows: Prepared[], p: Parameters, wantRelay: boolean): { reached: boolean; steps: WalkStep[] } {
  const samples = Number(p.samples)
  const gap = Number(p.gap)
  type Frame = {
    index: number
    stage: number
    counter: Counter
    previousMinute: number
    candidates: number[]
    candidateIndex: number
    chosen?: WalkStep
  }
  const stack: Frame[] = [{
    index: 0,
    stage: 0,
    counter: { aboveWatch: 0, aboveRelay: 0, belowWatch: 0, belowRelay: 0 },
    previousMinute: -Infinity,
    candidates: [],
    candidateIndex: 0,
  }]

  while (stack.length) {
    const frame = stack[stack.length - 1]
    if (frame.index >= rows.length) {
      if (!wantRelay) {
        // 全程未进入转报阶段，这就是一条走得通的不转报取值顺序
        return { reached: true, steps: stack.slice(1).map(entry => entry.chosen!).filter(Boolean) }
      }
      stack.pop()
      continue
    }
    const row = rows[frame.index]
    if (!frame.candidates.length) {
      frame.candidates = candidateValues(row, p, wantRelay)
      frame.candidateIndex = 0
    }
    if (frame.candidateIndex >= frame.candidates.length) {
      stack.pop()
      continue
    }
    const value = frame.candidates[frame.candidateIndex++]
    const gapBroken = frame.previousMinute !== -Infinity && row.minute - frame.previousMinute > gap
    const counter = gapBroken
      ? { aboveWatch: 0, aboveRelay: 0, belowWatch: 0, belowRelay: 0 }
      : { ...frame.counter }
    const nextCounter = counterAt(value, p, counter)
    const nextStage = stageAfter(frame.stage, nextCounter, samples)

    if (wantRelay && nextStage === 2) {
      const steps = stack.slice(1).map(entry => entry.chosen!).filter(Boolean)
      if (row.band) steps.push({ itemId: row.item.id, name: row.item.name, value, low: row.band.low, high: row.band.high })
      return { reached: true, steps }
    }
    if (!wantRelay && nextStage === 2) continue

    stack.push({
      index: frame.index + 1,
      stage: nextStage,
      counter: nextCounter,
      previousMinute: row.minute,
      candidates: [],
      candidateIndex: 0,
      chosen: row.band ? { itemId: row.item.id, name: row.item.name, value, low: row.band.low, high: row.band.high } : undefined,
    })
  }
  // 栈耗尽：转报搜索找不到转报走法；不转报搜索找不到不转报走法
  return { reached: false, steps: [] }
}

function intervalsOf(rows: Prepared[]): Interval[] {
  return rows.filter(row => row.band).map(row => ({
    itemId: row.item.id, name: row.item.name, low: row.band!.low, high: row.band!.high,
  }))
}

function buildWalks(rows: Prepared[], p: Parameters): Uncertainty | undefined {
  const bands = intervalsOf(rows)
  if (!bands.length) return undefined
  const relayRun = searchWalk(rows, p, true)
  const noRelayRun = searchWalk(rows, p, false)
  const verdict: Verdict = relayRun.reached && noRelayRun.reached ? 'possible' : relayRun.reached ? 'certain' : 'never'
  const walks: Walk[] = []
  if (relayRun.reached && relayRun.steps.length) {
    walks.push({ id: 'relay', label: '取值顺序 · 走通转报', outcome: 'relay', steps: relayRun.steps })
  }
  if (noRelayRun.reached && noRelayRun.steps.length) {
    walks.push({ id: 'no-relay', label: '取值顺序 · 全程不转报', outcome: 'no-relay', steps: noRelayRun.steps })
  }
  const reason =
    verdict === 'certain'
      ? `即使 ${bands.length} 个图像估读区间全部取最低值，仍会达到转报线，结论不受补测影响。`
      : verdict === 'never'
        ? `即使 ${bands.length} 个图像估读区间全部取最高值，也达不到连续转报条件。`
        : `存在两种结果：${bands.length} 个图像估读区间的取值会改变是否转报，值班员可按下方走法选择时点补测。`
  return { verdict, verdictLabel: verdictLabels[verdict], bandCount: bands.length, reason, walks }
}

export function evaluate(items: Item[], p: Parameters): Result {
  const watch = Number(p.watch)
  const relay = Number(p.relay)
  const samples = Number(p.samples)
  const buffer = Number(p.buffer)
  const gap = Number(p.gap)
  const rows = prepare(items)
  const findings: Finding[] = []
  const plot: Result['plot'] = {
    title: '东堤观测曲线',
    unit: 'cm',
    variant: 'line',
    marks: rows.map(row => ({
      label: `+${row.minute} min`,
      value: row.point ?? Math.round((row.band!.low + row.band!.high) / 2),
      low: row.band?.low,
      high: row.band?.high,
      kind: row.band ? 'band' : 'point',
      limit: Number.isFinite(relay) ? relay : undefined,
      group: row.band ? '图像估读区间' : '水尺读数',
    })),
  }
  if (!(watch < relay && Number.isInteger(samples) && samples >= 1 && gap > 0 && buffer >= 0)) {
    return { headline: '请复核演练线设置', summary: '关注线必须低于转报线，连续笔数至少为一。', metrics: [], findings, plot }
  }

  const base = baseEval(rows, p)
  findings.push(...base.findings)
  const uncertainty = buildWalks(rows, p)
  const usedSegments = segments(rows, gap)
  const headline = uncertainty
    ? `${uncertainty.verdictLabel} · ${uncertainty.bandCount} 个区间待补测`
    : rows.length
      ? `出现 ${findings.length} 次阶段切换`
      : '等待东堤观测'
  const summary = uncertainty
    ? uncertainty.reason
    : `模拟在「${stages[base.stage]}」阶段结束。时间断档重置连续读数 ${base.restarts} 次。结果用于社区演练回看。`

  return {
    headline,
    summary,
    metrics: [
      { label: '连贯样点', value: String(rows.length), detail: `分成 ${usedSegments.length} 段，重复时点优先保留水尺读数` },
      {
        label: '区间读数',
        value: uncertainty ? `${uncertainty.bandCount} 笔` : '0 笔',
        detail: uncertainty ? uncertainty.verdictLabel : '全部为水尺实测值',
      },
      { label: '终场阶段', value: stages[base.stage] ?? '平稳', detail: `按区间中值参考演算，回落缓冲 ${buffer} cm` },
      {
        label: '观测最高值',
        value: rows.length ? `${Math.max(...plot.marks.map(mark => mark.high ?? mark.value))} cm` : '—',
        detail: '区间按上沿计入最高值',
      },
    ],
    findings,
    plot,
    uncertainty,
  }
}
