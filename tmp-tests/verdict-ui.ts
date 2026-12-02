// 通过 localStorage 注入不同数据，验证三种结论的界面渲染
const base = 'http://localhost:19222'
const list = await (await fetch(base + '/json/new?about:blank', { method: 'PUT' })).json()
const ws = new WebSocket(list.webSocketDebuggerUrl)
await new Promise(r => ws.addEventListener('open', r, { once: true }))
let id = 0
const pending = new Map()
ws.addEventListener('message', e => {
  const m = JSON.parse(e.data)
  if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); p.resolve(m.result) }
})
const send = (method: string, params: any = {}) => new Promise<any>((resolve, reject) => {
  const mid = ++id; pending.set(mid, { resolve, reject }); ws.send(JSON.stringify({ id: mid, method, params }))
})
await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable')
ws.addEventListener('message', e2 => { const m = JSON.parse(e2.data); if (m.method === 'Runtime.consoleAPICalled' || m.method === 'Log.entryAdded') console.log('BROWSER:', JSON.stringify(m.params).slice(0,300)) })
await send('Page.navigate', { url: 'http://localhost:18899/' })
await new Promise(r => setTimeout(r, 600))
const ev = async (expression: string) => {
  const wrapped = expression.includes(';') || expression.trim().startsWith('const ') || expression.trim().startsWith('localStorage') ? `(() => { ${expression} })()` : expression
  const r = await send('Runtime.evaluate', { expression: wrapped, returnByValue: true, awaitPromise: true })
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
  return r.result.value
}
const assert = (c: boolean, m: string) => { console.log((c ? '✓ ' : '✗ ') + m); if (!c) process.exitCode = 1 }

function item(id: string, minute: number, height: number, sensor: string, low = 0) {
  return { id, name: id, group: '东堤水尺', values: { minute, height, low, sensor }, note: '' }
}
const params = { watch: 210, relay: 245, samples: 3, buffer: 12, gap: 3 }

async function seed(items: any[]) {
  await ev(`localStorage.clear()`)
  const key = 'xuzhe-01-floodbook-station:workspace:v1'
  const state = { items, runs: [], handoffs: [], role: 'operator' }
  await ev(`localStorage.setItem(${JSON.stringify(key)}, ${JSON.stringify(JSON.stringify(state))})`)
}
async function runAndRead() {
  const dbg = await ev(`[...document.querySelectorAll('form button')].map(b=>b.className).join(' || ') || 'NO BUTTON'`)
  console.log('debug button:', dbg)
  await send('Page.navigate', { url: 'http://localhost:18899/workbench' })
  await new Promise(r => setTimeout(r, 1200))
  const html = await ev(`document.body.innerHTML.length`)
  console.log('body len', html, 'url:', await ev('location.href'))
  console.log('DOM:', await ev('document.body.innerHTML.slice(600,1600)'))
  await ev(`document.querySelector('form.panel button.app-button.primary').click()`)
  await new Promise(r => setTimeout(r, 400))
  return ev(`JSON.stringify({
    verdict: document.querySelector('[data-testid^=verdict-]')?.getAttribute('data-testid'),
    pill: document.querySelector('[data-testid^=verdict-] .pill')?.textContent,
    walks: [...document.querySelectorAll('[data-testid^=walk-]')].map(w => w.getAttribute('data-testid')),
    bands: document.querySelectorAll('.plot-row.is-band').length,
  })`)
}

// 一定转报
await seed([item('a', 0, 260, '图像估读', 246), item('b', 2, 260, '图像估读', 246), item('c', 4, 270, '图像估读', 247)])
let r = JSON.parse(await runAndRead())
assert(r.verdict === 'verdict-certain', '一定转报渲染 testid：' + r.verdict)
assert(r.pill === '一定转报', '一定转报标签文案')
assert(r.walks.length === 1 && r.walks[0] === 'walk-relay', '一定转报只给转报走法：' + r.walks)
assert(r.bands === 3, '曲线图渲染 3 个区间带')

// 不会转报
await seed([item('a', 0, 200, '水尺读数'), item('b', 2, 244, '图像估读', 230), item('c', 4, 205, '水尺读数'), item('d', 6, 244, '图像估读', 235), item('e', 8, 205, '水尺读数')])
r = JSON.parse(await runAndRead())
assert(r.verdict === 'verdict-never', '不会转报渲染 testid：' + r.verdict)
assert(r.pill === '不会转报', '不会转报标签文案')
assert(r.walks.length === 1 && r.walks[0] === 'walk-no-relay', '不会转报只给不转报走法：' + r.walks)

// 可能转报（两种走法）
await seed([
  item('a', 0, 188, '水尺读数'), item('b', 2, 215, '图像估读', 198), item('c', 4, 207, '水尺读数'),
  item('d', 6, 222, '水尺读数'), item('e', 8, 250, '图像估读', 240), item('f', 10, 252, '水尺读数'),
  item('g', 12, 248, '图像估读', 236), item('h', 14, 205, '水尺读数'),
])
r = JSON.parse(await runAndRead())
assert(r.verdict === 'verdict-possible', '可能转报渲染 testid：' + r.verdict)
assert(r.walks.includes('walk-relay') && r.walks.includes('walk-no-relay'), '可能转报给两条走法：' + r.walks)
void params
ws.close()
console.log(process.exitCode ? '\n有失败' : '\n三种结论界面渲染全部正确')
