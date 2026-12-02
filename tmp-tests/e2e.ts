// 极简 CDP 客户端：导航、执行 JS、返回表达式结果
const base = 'http://localhost:19222'

async function cdp() {
  const list = await (await fetch(base + '/json/new?http://localhost:18899/', { method: 'PUT' })).json()
  const ws = new WebSocket(list.webSocketDebuggerUrl)
  await new Promise(resolve => ws.addEventListener('open', resolve, { once: true }))
  let id = 0
  const pending = new Map()
  ws.addEventListener('message', event => {
    const msg = JSON.parse(event.data)
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id)
      pending.delete(msg.id)
      if (msg.error) reject(new Error(JSON.stringify(msg.error)))
      else resolve(msg.result)
    }
  })
  function send(method: string, params: any = {}) {
    const mid = ++id
    ws.send(JSON.stringify({ id: mid, method, params }))
    return new Promise<any>((resolve, reject) => pending.set(mid, { resolve, reject }))
  }
  await send('Page.enable')
  await send('Runtime.enable')
  async function evalJs(expression: string) {
    const wrapped = expression.includes(';') || expression.trim().startsWith('const ') || expression.trim().startsWith('localStorage') ? `(() => { ${expression} })()` : expression
    const r = await send('Runtime.evaluate', { expression: wrapped, returnByValue: true, awaitPromise: true })
    if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text))
    return r.result.value
  }
  async function navigate(path: string) {
    await send('Page.navigate', { url: 'http://localhost:18899' + path })
    await new Promise(r => setTimeout(r, 700))
  }
  return { evalJs, navigate, close: () => ws.close() }
}

const assert = (cond: boolean, msg: string) => { if (!cond) { console.error('✗ ' + msg); process.exitCode = 1 } else console.log('✓ ' + msg) }

const browser = await cdp()
const $ = (sel: string) => `document.querySelector(${JSON.stringify(sel)})`
const text = async (sel: string) => browser.evalJs(`${$(sel)}?.textContent ?? ''`)

await browser.navigate('/workbench')
// 清空存储并刷新，回到首次装载的样例数据
await browser.evalJs(`localStorage.clear()`)
await browser.navigate('/workbench')

// 1. 推演并检查三态结论
await browser.evalJs(`${$('form.panel .app-button.primary')}.click()`)
await new Promise(r => setTimeout(r, 500))
const verdictText = await text('[data-testid^="verdict-"] h2')
assert(/区间推演结论/.test(verdictText), '推演页出现区间推演结论区块')
const verdictPill = await text('[data-testid^="verdict-"] .pill')
assert(/一定转报|可能转报|不会转报/.test(verdictPill), `结论标签为三态之一：${verdictPill}`)
const walkCards = await browser.evalJs('document.querySelectorAll("[data-testid^=walk-]").length')
assert(walkCards >= 1, `至少渲染一条取值走法（实际 ${walkCards} 条）`)
const steps = await browser.evalJs('document.querySelectorAll(".walk-step").length')
assert(steps >= 2, `走法列出区间时点（实际 ${steps} 步）`)
const supplementButtons = await browser.evalJs('document.querySelectorAll(".supplement-button").length')
assert(supplementButtons >= 1, '走法里提供“选此时点补测”入口')

// 2. 打开补测弹窗，验证原区间可见、越界保存失败可重试
await browser.evalJs('document.querySelector(".supplement-button").click()')
await new Promise(r => setTimeout(r, 300))
const origin = await text('.origin-card')
assert(/原区间/.test(origin), '补测弹窗展示原区间：' + origin.replace(/\s+/g, ' ').trim())
// 填一个下沿大于上沿的非法值
await browser.evalJs(`
  const inputs = document.querySelectorAll('.supplement input[type=number]');
  inputs[0].value = 300; inputs[0].dispatchEvent(new Event('input', {bubbles:true}));
  inputs[1].value = 210; inputs[1].dispatchEvent(new Event('input', {bubbles:true}));
  document.querySelector('.supplement form .app-button.primary').click();
`)
await new Promise(r => setTimeout(r, 300))
const error1 = await text('.supplement .feedback')
assert(/区间下沿/.test(error1), '非法区间被拦截并提示：' + error1)
const stillOpen = await browser.evalJs('!!document.querySelector(".supplement")')
assert(stillOpen, '保存失败后弹窗保留，可重试')
const stateAfterFail = await browser.evalJs(`JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k=>k.includes('workspace')))).items.find(i=>i.id==='SW02').values`)
assert(Number(stateAfterFail.low) === 198 && Number(stateAfterFail.height) === 215, '失败后存储里仍是原区间')

// 3. 合法收窄区间保存 -> 结论失效
await browser.evalJs(`
  const inputs = document.querySelectorAll('.supplement input[type=number]');
  inputs[0].value = 205; inputs[0].dispatchEvent(new Event('input', {bubbles:true}));
  inputs[1].value = 212; inputs[1].dispatchEvent(new Event('input', {bubbles:true}));
  document.querySelector('.supplement form .app-button.primary').click();
`)
await new Promise(r => setTimeout(r, 400))
const dialogGone = await browser.evalJs('!document.querySelector(".supplement")')
assert(dialogGone, '合法补测保存后弹窗关闭')
const staleBanner = await text('.stale-banner h2')
assert(/失效/.test(staleBanner), '受影响结论出现失效横幅：' + staleBanner)
const oldResultStillVisible = await browser.evalJs('!!document.querySelector("[data-testid=result]")')
assert(oldResultStillVisible, '重算前原区间与原结论仍显示在页面上')

// 4. 重算
await browser.evalJs(`document.querySelector('.stale-banner .app-button.primary').click()`)
await new Promise(r => setTimeout(r, 400))
const bannerGone = await browser.evalJs('!document.querySelector(".stale-banner")')
assert(bannerGone, '重算后失效横幅消失，结论恢复有效')

// 5. 记录页区间展示
await browser.navigate('/records')
const bandCell = await browser.evalJs(`[...document.querySelectorAll('td .band-value')].map(e=>e.textContent).join('|')`)
assert(/205–212/.test(bandCell), '记录页以区间形式展示图像估读：' + bandCell)

// 6. 交接页失效拦截签发
await browser.navigate('/handoff')
const handoffText = await text('main')
assert(/演算历史|交接凭证/.test(handoffText), '交接页正常加载')

browser.close()
console.log(process.exitCode ? '\n有失败项' : '\n端到端流程全部通过')
