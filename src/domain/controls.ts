import type { Field, Scenario } from '../core/types'

export const controls: Field[] = [
  {"key": "watch", "label": "关注演练线", "type": "number", "unit": "cm", "min": 0, "max": 800, "step": 1},
  {"key": "relay", "label": "转报演练线", "type": "number", "unit": "cm", "min": 0, "max": 800, "step": 1},
  {"key": "samples", "label": "连续采样数", "type": "number", "unit": "笔", "min": 1, "max": 6, "step": 1},
  {"key": "buffer", "label": "回落滞差", "type": "number", "unit": "cm", "min": 0, "max": 40, "step": 1},
  {"key": "gap", "label": "连贯间隔", "type": "number", "unit": "min", "min": 1, "max": 20, "step": 1},
]

export const scenarios: Scenario[] = [
  {"name": "东堤日班", "description": "高水位出现后连续确认，回落采用宽滞差。", "values": {"watch": 210, "relay": 245, "samples": 3, "buffer": 12, "gap": 3}},
  {"name": "窄距复盘", "description": "缩小滞差，检查样本内的完整升级和降级。", "values": {"watch": 208, "relay": 246, "samples": 2, "buffer": 3, "gap": 3}},
  {"name": "收紧采样", "description": "缩短最大间隔，回放时间断档的影响。", "values": {"watch": 210, "relay": 245, "samples": 2, "buffer": 15, "gap": 1}},
]
