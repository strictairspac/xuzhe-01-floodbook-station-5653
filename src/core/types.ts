export type InputValue = string | number
export type Field = { key: string; label: string; type: 'number' | 'text' | 'select'; unit?: string; min?: number; max?: number; step?: number; options?: string[]; optional?: boolean }
export type Item = { id: string; name: string; group: string; values: Record<string, InputValue>; note: string }
export type Scenario = { name: string; description: string; values: Record<string, InputValue> }
export type Tone = 'good' | 'warn' | 'neutral'
export type Finding = { id: string; title: string; detail: string; value: string; tone: Tone }
export type Metric = { label: string; value: string; detail: string }
export type Mark = { label: string; value: number; limit?: number; group?: string; low?: number; high?: number; kind?: 'point' | 'band' }
export type Plot = { title: string; unit: string; marks: Mark[]; variant: 'bars' | 'line' | 'range' | 'matrix' | 'stack' }

/** 区间读数：图像估读只能确认水位落在 [low, high] 区间内 */
export type Interval = { itemId: string; name: string; low: number; high: number }
/** 一条取值走法中的某个区间时点取值 */
export type WalkStep = { itemId: string; name: string; value: number; low: number; high: number }
/** 一条能走通的取值顺序 */
export type Walk = { id: string; label: string; outcome: 'relay' | 'no-relay'; steps: WalkStep[]; kept?: boolean }
/** 推演结论：一定转报 / 可能转报 / 不会转报 */
export type Verdict = 'certain' | 'possible' | 'never'
export type Uncertainty = {
  verdict: Verdict
  verdictLabel: string
  bandCount: number
  reason: string
  walks: Walk[]
}

export type Result = {
  headline: string
  summary: string
  metrics: Metric[]
  findings: Finding[]
  plot: Plot
  uncertainty?: Uncertainty
}
export type Parameters = Record<string, InputValue>

export type Role = 'operator' | 'reviewer' | 'reader'
export type Snapshot = {
  id: string
  at: string
  scenario: string
  parameters: Parameters
  inputs: string[]
  inputIds: string[]
  result: Result
  /** 补测收窄区间后，受影响结论会失效，等待重算 */
  stale?: { reason: string; at: string }
}
export type Handoff = { runId: string; at: string; note: string }
export type State = { items: Item[]; runs: Snapshot[]; handoffs: Handoff[]; role: Role }
