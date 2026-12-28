import RNFS from 'react-native-fs'
import { BUILTIN_FUSION_SOURCE_ASSET, BUILTIN_FUSION_SOURCE_ID } from '@/config/builtinSource'
import { saveBuiltinUserApi } from '@/utils/data'
import { log } from '@/utils/log'

const maxBuiltinScriptLength = 4 * 1024 * 1024

// 读取安装包中的内置音源脚本，并写入用户音源存储（首次安装或脚本更新时生效）
export const ensureBuiltinFusionSource = async (): Promise<string | null> => {
  try {
    const script = await RNFS.readFileAssets(BUILTIN_FUSION_SOURCE_ASSET, 'utf8')
    if (!script || script.length > maxBuiltinScriptLength) {
      throw new Error('内置音源资源为空或超出大小限制')
    }
    await saveBuiltinUserApi(BUILTIN_FUSION_SOURCE_ID, script)
    return BUILTIN_FUSION_SOURCE_ID
  } catch (error: any) {
    log.error('load builtin source failed:', error?.message ?? String(error))
    return null
  }
}
