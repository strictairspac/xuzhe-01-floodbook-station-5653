import type { Finding, Item, Parameters, Result } from '../core/types'

const stages = ['平稳', '关注', '转报'] as const

export function evaluate(items: Item[], p: Parameters): Result {
  const watch = Number(p.watch)
  const relay = Number(p.relay)
  const samples = Number(p.samples)
  const buffer = Number(p.buffer)
  const gap = Number(p.gap)
  const findings: Finding[] = []
  const byMinute = new Map<number, Item>()

  for (const item of items) {
    const minute = Number(item.values.minute)
    const height = Number(item.values.height)
    if (!Number.isFinite(minute) || !Number.isFinite(height)) continue
    const previous = byMinute.get(minute)
    if (!previous || item.values.sensor === '水尺读数' || previous.values.sensor !== '水尺读数') {
      byMinute.set(minute, item)
    }
  }

  const readings = [...byMinute].sort(([left], [right]) => left - right)
  const plot: Result['plot'] = {
    title: '东堤观测曲线',
    unit: 'cm',
    variant: 'line',
    marks: readings.map(([minute, item]) => ({ label: `+${minute} min`, value: Number(item.values.height), limit: Number.isFinite(relay) ? relay : undefined })),
  }
  if (!(watch < relay && Number.isInteger(samples) && samples >= 1 && gap > 0 && buffer >= 0)) {
    return { headline: '请复核演练线设置', summary: '关注线必须低于转报线，连续笔数至少为一。', metrics: [], findings, plot }
  }

  let stage = 0
  let previousMinute = -Infinity
  let aboveWatch = 0
  let aboveRelay = 0
  let belowWatch = 0
  let belowRelay = 0
  let restarts = 0
  for (const [minute, item] of readings) {
    const height = Number(item.values.height)
    if (minute - previousMinute > gap) {
      aboveWatch = aboveRelay = belowWatch = belowRelay = 0
      if (previousMinute !== -Infinity) restarts++
    }
    previousMinute = minute
    aboveWatch = height >= watch ? aboveWatch + 1 : 0
    aboveRelay = height >= relay ? aboveRelay + 1 : 0
    belowWatch = height < watch - buffer ? belowWatch + 1 : 0
    belowRelay = height < relay - buffer ? belowRelay + 1 : 0
    let next = stage
    if (aboveRelay >= samples) next = 2
    else if (stage < 2 && aboveWatch >= samples) next = 1
    else if (belowWatch >= samples) next = 0
    else if (stage === 2 && belowRelay >= samples) next = 1
    if (next === stage) continue
    findings.push({
      id: item.id, title: `${stages[stage]} → ${stages[next]}`,
      detail: `${item.name}在 +${minute} 分钟满足连续 ${samples} 笔演练条件。`,
      value: `${height} cm`, tone: next > stage ? 'warn' : 'good',
    })
    stage = next
  }

  return {
    headline: readings.length ? `出现 ${findings.length} 次阶段切换` : '等待东堤观测',
    summary: `模拟在「${stages[stage]}」阶段结束。时间断档重置连续读数 ${restarts} 次。结果用于社区演练回看。`,
    metrics: [
      { label: '连贯样点', value: String(readings.length), detail: '重复时点优先保留水尺读数' },
      { label: '终场阶段', value: stages[stage] ?? '平稳', detail: `回落缓冲 ${buffer} cm` },
      { label: '观测最高值', value: readings.length ? `${Math.max(...plot.marks.map(mark => mark.value))} cm` : '—', detail: '实际录入的模拟读数' },
    ],
    findings,
    plot,
  }
}
