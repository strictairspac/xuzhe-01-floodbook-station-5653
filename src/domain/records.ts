import type { Field, Item } from '../core/types'

export const fields: Field[] = [
  {"key": "minute", "label": "偏移分钟", "type": "number", "unit": "min", "min": 0, "max": 180, "step": 1},
  {"key": "height", "label": "水尺高度", "type": "number", "unit": "cm", "min": 0, "max": 800, "step": 1},
  {"key": "sensor", "label": "观测方式", "type": "select", "options": ["水尺读数", "图像估读"]},
]

export const seedRecords: Item[] = [
  {"id": "SW01", "name": "06:40 起报", "group": "东堤水尺", "values": {"minute": 0, "height": 188, "sensor": "水尺读数"}, "note": "演练开始时由东岗和西岗共同读尺。"},
  {"id": "SW02", "name": "06:42 桥孔涌浪", "group": "东堤水尺", "values": {"minute": 2, "height": 211, "sensor": "图像估读"}, "note": "单帧涌浪，等待后一个时点确认。"},
  {"id": "SW03", "name": "06:44 桥栏复测", "group": "东堤水尺", "values": {"minute": 4, "height": 207, "sensor": "水尺读数"}, "note": "读数略低于上一观测点。"},
  {"id": "SW04", "name": "06:46 抬升", "group": "东堤水尺", "values": {"minute": 6, "height": 222, "sensor": "水尺读数"}, "note": "过岸线模拟标记记录已完成。"},
  {"id": "SW05", "name": "06:48 峰值", "group": "东堤水尺", "values": {"minute": 8, "height": 247, "sensor": "水尺读数"}, "note": "与对讲报数回读一致。"},
  {"id": "SW06", "name": "06:50 峰值复测", "group": "东堤水尺", "values": {"minute": 10, "height": 252, "sensor": "水尺读数"}, "note": "导演组要求保留原始读数。"},
  {"id": "SW07", "name": "06:52 回落", "group": "东堤水尺", "values": {"minute": 12, "height": 212, "sensor": "水尺读数"}, "note": "当班观察员先填原值。"},
  {"id": "SW08", "name": "06:54 二次回落", "group": "东堤水尺", "values": {"minute": 14, "height": 205, "sensor": "水尺读数"}, "note": "回落线附近复读了一次。"},
]
