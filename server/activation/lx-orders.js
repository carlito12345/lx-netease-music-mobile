/* The authorization center provides its existing api(), escapeHtml(), fmt() and toast(). */
(() => {
  adminPageNames.add('lx-orders')
  selectAdminPage()
  const list = document.querySelector('#lx-orders')
  const status = document.querySelector('#lx-orders-status')
  const refresh = document.querySelector('#lx-orders-refresh')
  const dialog = document.querySelector('#lx-payment-dialog')
  const form = document.querySelector('#lx-payment-form')
  const error = document.querySelector('#lx-payment-error')
  const submit = form.querySelector('[type="submit"]')
  const money = new Intl.NumberFormat('zh-CN', { style: 'currency', currency: 'CNY' })
  let orders = []
  let active = null

  async function load() {
    refresh.disabled = true
    status.textContent = '正在加载…'
    try {
      const data = await api('/admin/api/lx/orders')
      orders = data.orders
      list.innerHTML = orders.map((row, index) => {
        const state = row.paid_at ? '永久授权' : row.id ? '待登记到账' : row.trial_ends > data.now ? '试用中' : '试用已到期'
        return '<tr><td>' + escapeHtml(row.id ?? '—') + '</td><td>' + escapeHtml(row.last_four)
          + '</td><td>' + (row.amount == null ? '—' : money.format(row.amount / 100))
          + '</td><td>' + escapeHtml(fmt(new Date(row.trial_ends * 1000).toISOString()))
          + '</td><td>' + state + '</td><td>'
          + (row.id && !row.paid_at ? '<button type="button" class="ghost" data-lx-index="' + index + '">登记到账</button>' : '—')
          + '</td></tr>'
      }).join('')
      status.textContent = orders.length ? '' : '还没有绑定车辆。'
    } catch (failure) {
      list.replaceChildren()
      status.textContent = failure.message
    } finally {
      refresh.disabled = false
    }
  }

  list.addEventListener('click', event => {
    const button = event.target.closest('[data-lx-index]')
    if (!button) return
    active = orders[Number(button.dataset.lxIndex)]
    form.reset()
    error.textContent = ''
    document.querySelector('#lx-payment-label').textContent =
      active.id + ' · VIN 尾号 ' + active.last_four + ' · 应收 ' + money.format(active.amount / 100)
    dialog.showModal()
  })
  form.addEventListener('submit', async event => {
    event.preventDefault()
    if (!active || submit.disabled) return
    const amount = Math.round(Number(form.elements.amount.value) * 100)
    if (amount !== active.amount) {
      error.textContent = '实收金额与订单金额不符'
      return
    }
    submit.disabled = true
    error.textContent = ''
    try {
      await api('/admin/api/lx/orders/confirm', {
        method: 'POST',
        body: JSON.stringify({ id: active.id, amount, wechatTrade: form.elements.trade.value.trim() }),
      })
      dialog.close()
      toast('已登记到账')
      await load()
    } catch (failure) {
      error.textContent = failure.message
    } finally {
      submit.disabled = false
    }
  })
  document.querySelector('#lx-payment-cancel').addEventListener('click', () => dialog.close())
  refresh.addEventListener('click', () => void load())
  const show = () => { if (location.hash === '#lx-orders' && !document.querySelector('#dashboard').hidden) void load() }
  window.addEventListener('hashchange', show)
  new MutationObserver(show).observe(document.querySelector('#dashboard'), { attributes: true, attributeFilter: ['hidden'] })
  show()
})()
