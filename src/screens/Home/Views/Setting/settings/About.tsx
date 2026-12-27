import { memo } from 'react'
import { View, TouchableOpacity } from 'react-native'

import Section from '../components/Section'

import { FONT_REPOSITORY_PAGE_URL, GITEE_DOWNLOAD_PAGE_URL, PLUGIN_MIRROR_PAGE_URL, PLUGIN_REPOSITORY_PAGE_URL, PROJECT_PAGE_URL, RELEASES_PAGE_URL } from '@/config/publicServices'
import { useVersionInfo } from '@/store/version/hook'
import { createStyle, openUrl } from '@/utils/tools'
import { useTheme } from '@/store/theme/hook'
import { useI18n } from '@/lang'
import Text from '@/components/common/Text'
import { DESIGN } from '@/theme/design'

export default memo(() => {
  const theme = useTheme()
  const t = useI18n()
  const { version, versionCode } = useVersionInfo()
  const link = (label: string, url: string) => (
    <TouchableOpacity key={url} accessibilityRole="link" style={styles.link} onPress={() => { void openUrl(url) }}>
      <Text color={theme['c-primary-font']} style={styles.linkText}>{label}</Text>
    </TouchableOpacity>
  )

  return (
    <Section title={t('setting_about')} bgColor={DESIGN.cardDark2}>
      <View style={styles.part}>
        <Text color={theme['c-primary']} style={styles.name}>LX Music 网易版</Text>
        <Text style={styles.version}>版本 {version}（{versionCode}）</Text>
        <Text style={styles.text}>由 carlito 维护的免费开源播放器，面向 Android 手机和车机，提供本地曲库、歌单管理和歌词展示。</Text>
      </View>
      <View style={styles.part}>
        <Text accessibilityRole="header" style={styles.heading}>下载与更新</Text>
        <Text style={styles.text}>GitHub Releases 提供 ARM64 安装包，应用内的「在线升级」也会打开该页面。覆盖安装旧版前，请备份歌单和设置，并核对应用签名。</Text>
        {link('GitHub 下载与版本记录', RELEASES_PAGE_URL)}
        {link('Gitee 下载页', GITEE_DOWNLOAD_PAGE_URL)}
      </View>
      <View style={styles.part}>
        <Text accessibilityRole="header" style={styles.heading}>项目与许可</Text>
        <Text style={styles.text}>本项目基于 LX-N Music 和洛雪音乐移动版，保留上游的 Apache-2.0 许可及各第三方组件适用的许可。carlito 独立拥有权利的原创改动采用 MIT 许可。</Text>
        {link('本项目源码', PROJECT_PAGE_URL)}
        {link('上游项目与第三方署名', `${PROJECT_PAGE_URL}/blob/main/NOTICE`)}
      </View>
      <View style={styles.part}>
        <Text accessibilityRole="header" style={styles.heading}>插件与字体</Text>
        <Text style={styles.text}>扩展中心会在 GitHub 和 Gitee 之间选择下载较快的插件源。字体从原仓库按需下载，授权以字体作者的说明为准。</Text>
        {link('插件镜像（GitHub）', PLUGIN_MIRROR_PAGE_URL)}
        {link('插件仓库（Gitee）', PLUGIN_REPOSITORY_PAGE_URL)}
        {link('字体库原仓库（GitHub）', FONT_REPOSITORY_PAGE_URL)}
      </View>
      <View style={styles.part}>
        <Text accessibilityRole="header" style={styles.heading}>反馈与支持</Text>
        <Text style={styles.text}>反馈时请附上应用版本、设备型号、Android 版本和复现步骤。赞助完全自愿。</Text>
        {link('通过 GitHub 反馈问题', `${PROJECT_PAGE_URL}/issues`)}
        {link('自愿赞助', `${PROJECT_PAGE_URL}/blob/main/SUPPORT.md`)}
      </View>
      <View style={styles.part}>
        <Text accessibilityRole="header" style={styles.heading}>致谢</Text>
        <Text style={styles.acknowledgement}>感谢 Gitee 协作开发者 @🥀⃟自渡ꦻ。</Text>
      </View>
    </Section>
  )
})

const styles = createStyle({
  part: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  name: {
    fontSize: 20,
    fontWeight: '700',
  },
  version: {
    fontSize: 13,
    marginTop: 4,
    marginBottom: 8,
  },
  heading: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 4,
  },
  text: {
    fontSize: 14,
    lineHeight: 21,
  },
  acknowledgement: {
    fontSize: 14,
    includeFontPadding: true,
  },
  link: {
    alignSelf: 'flex-start',
    marginTop: 4,
    paddingVertical: 4,
  },
  linkText: {
    fontSize: 14,
    textDecorationLine: 'underline',
  },
})
