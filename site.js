const scenes = {
  player: {
    title: ['一眼看到，', '顺手就能切歌。'],
    body: '封面、曲目信息、进度和播放键集中在同一页。实时频谱随音乐变化，也可以切换到波形、点阵或关闭视效。',
    alt: '浅蓝播放器，专辑封面两侧有实时频谱',
  },
  ripple: {
    title: ['把歌词放到前景。'],
    body: '进入沉浸歌词后，播放控件收起，歌词随播放进度更新。涟漪是可选样式之一，轻触可以唤出控制。',
    alt: '深红色涟漪背景上的居中双语歌词',
  },
  themes: {
    title: ['同一首歌，', '换一种底色。'],
    body: '在装扮中心查看可选主题。曜金的深色基调、冰川的清蓝和青瓷的淡绿，各自带来不同的界面观感。',
    alt: '装扮中心展示曜金、硬核金属、青瓷和冰川等主题预览',
  },
  local: {
    title: ['本地曲目，', '也能唱出歌词。'],
    body: '匹配到本地歌词后，歌词随曲目进度滚动。切到沉浸页，依旧能看到曲目信息、当前歌词和时钟。',
    alt: '本地曲目的沉浸歌词界面，左侧同步显示多行歌词',
  },
}

const tabs = [...document.querySelectorAll('[role="tab"]')]
const panel = document.querySelector('#scene')
const image = document.querySelector('#scene-image')
const heading = document.querySelector('#scene-title')
const description = document.querySelector('#scene-description')
const screen = document.querySelector('#screen-open')
const lightbox = document.querySelector('#lightbox')
let active = tabs[0]

function select(tab, focus = false) {
  if (focus) tab.focus()
  if (tab === active) return
  active.setAttribute('aria-selected', 'false')
  active.tabIndex = -1
  active = tab
  tab.setAttribute('aria-selected', 'true')
  tab.tabIndex = 0
  const name = tab.dataset.scene
  const scene = scenes[name]
  panel.setAttribute('aria-labelledby', tab.id)
  panel.dataset.scene = name
  heading.replaceChildren(...scene.title.flatMap((line, index) => index ? [document.createElement('br'), line] : [line]))
  description.textContent = scene.body
  image.alt = scene.alt
  image.src = 'media/' + name + '.webp'
  screen.setAttribute('aria-label', '放大' + tab.textContent + '界面')
  panel.classList.remove('swap')
  requestAnimationFrame(() => requestAnimationFrame(() => panel.classList.add('swap')))
}

tabs.forEach((tab, index) => {
  tab.addEventListener('click', () => select(tab))
  tab.addEventListener('keydown', event => {
    const next = {
      ArrowRight: (index + 1) % tabs.length,
      ArrowLeft: (index + tabs.length - 1) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    }[event.key]
    if (next === undefined) return
    event.preventDefault()
    select(tabs[next], true)
  })
})

screen.addEventListener('click', () => {
  const full = document.querySelector('#lightbox-image')
  full.src = image.currentSrc || image.src
  full.alt = image.alt
  document.querySelector('#lightbox-title').textContent = active.textContent + ' · 应用截图'
  lightbox.showModal()
})
lightbox.addEventListener('click', event => {
  if (event.target === lightbox) lightbox.close()
})
document.querySelector('#local-link').addEventListener('click', () => select(document.querySelector('#tab-local')))
