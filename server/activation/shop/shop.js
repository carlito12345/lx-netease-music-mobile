'use strict'

const token = location.hash.slice(1)
const vehicle = document.querySelector('#vehicle')
const price = document.querySelector('#price')
const status = document.querySelector('#status')
const checkout = document.querySelector('#checkout')
const qr = document.querySelector('#qr')
const order = document.querySelector('#order')
const copy = document.querySelector('#copy')
const action = document.querySelector('#action')
const currency = new Intl.NumberFormat('zh-CN', { style: 'currency', currency: 'CNY' })
let busy = false
let state = 'loading'

function render(data) {
  state = data.state
  action.hidden = !['ready', 'pending'].includes(state)
  checkout.hidden = state !== 'pending'
  if (data.vinLastFour) vehicle.textContent = '绑定车机 · VIN 尾号 ' + data.vinLastFour
  if (Number.isInteger(data.amount)) {
    price.textContent = currency.format(data.amount / 100)
    price.hidden = false
  }
  if (state === 'ready') {
    status.textContent = '订单只适用于这台车机。生成订单后即可扫码付款。'
    action.textContent = '生成订单'
  } else if (state === 'pending') {
    order.textContent = data.order
    if (data.qr && qr.getAttribute('src') !== data.qr) qr.src = data.qr
    status.textContent = '付款后等待管理员核对到账。已付过款请勿重复付款。'
    action.textContent = '刷新付款状态'
  } else if (state === 'paid') {
    status.textContent = '已确认收款。请返回车机，刷新授权。'
    qr.removeAttribute('src')
  } else {
    status.textContent = state === 'invalid' ? '链接已失效，请从车机重新打开商城。' : '商城暂时不可用。'
  }
}

async function load(op) {
  if (busy) return
  busy = action.disabled = true
  try {
    const reply = await fetch('./shop/api', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, op, includeQr: !qr.hasAttribute('src') }),
    })
    if (!reply.ok && reply.status !== 403) throw new Error('Unavailable')
    render(await reply.json())
  } catch {
    status.textContent = '暂时连不上商城，请重试。'
    action.textContent = '重试'
    action.hidden = false
  } finally {
    busy = action.disabled = false
  }
}

action.addEventListener('click', () => void load(state === 'ready' ? 'create' : 'status'))
copy.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(order.textContent)
    copy.textContent = '已复制'
  } catch {
    copy.textContent = '请手动复制'
  }
})
if (/^[-_A-Za-z0-9]{43}$/.test(token)) {
  void load('status')
  setInterval(() => {
    if (state === 'pending' && !document.hidden) void load('status')
  }, 10000)
} else {
  render({ state: 'invalid' })
}
