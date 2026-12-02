import type { Field, Item } from '../core/types'

export const fields: Field[] = [
  {"key": "minute", "label": "偏移分钟", "type": "number", "unit": "min", "min": 0, "max": 180, "step": 1},
  {"key": "height", "label": "水尺高度/区间上沿", "type": "number", "unit": "cm", "min": 0, "max": 800, "step": 1},
  {"key": "low", "label": "区间下沿", "type": "number", "unit": "cm", "min": 0, "max": 800, "step": 1, "optional": true},
  {"key": "sensor", "label": "观测方式", "type": "select", "options": ["水尺读数", "图像估读"]},
]

export const seedRecords: Item[] = [
  {"id": "SW01", "name": "06:40 起报", "group": "东堤水尺", "values": {"minute": 0, "height": 188, "low": 0, "sensor": "水尺读数"}, "note": "演练开始时由东岗和西岗共同读尺。"},
  {"id": "SW02", "name": "06:42 桥孔涌浪", "group": "东堤水尺", "values": {"minute": 2, "height": 215, "low": 198, "sensor": "图像估读"}, "note": "单帧涌浪照片只能确认水位落在 198–215 cm，等待补测定值。"},
  {"id": "SW03", "name": "06:44 桥栏复测", "group": "东堤水尺", "values": {"minute": 4, "height": 207, "low": 0, "sensor": "水尺读数"}, "note": "读数略低于上一观测点。"},
  {"id": "SW04", "name": "06:46 抬升", "group": "东堤水尺", "values": {"minute": 6, "height": 222, "low": 0, "sensor": "水尺读数"}, "note": "过岸线模拟标记记录已完成。"},
  {"id": "SW05", "name": "06:48 峰值照片", "group": "东堤水尺", "values": {"minute": 8, "height": 250, "low": 240, "sensor": "图像估读"}, "note": "照片估读区间 240–250 cm，峰值是否越过转报线待补测。"},
  {"id": "SW06", "name": "06:50 峰值复测", "group": "东堤水尺", "values": {"minute": 10, "height": 252, "low": 0, "sensor": "水尺读数"}, "note": "导演组要求保留原始读数。"},
  {"id": "SW07", "name": "06:52 高位照片", "group": "东堤水尺", "values": {"minute": 12, "height": 248, "low": 236, "sensor": "图像估读"}, "note": "夜间照片清晰度不足，只能确认 236–248 cm 区间。"},
  {"id": "SW08", "name": "06:54 二次回落", "group": "东堤水尺", "values": {"minute": 14, "height": 205, "low": 0, "sensor": "水尺读数"}, "note": "回落线附近复读了一次。"},
]
