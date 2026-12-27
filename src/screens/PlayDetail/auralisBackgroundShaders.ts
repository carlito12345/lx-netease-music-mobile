import { pluginData } from '@/plugins/features'

export const backgroundShader = (mode: string) => pluginData<{ shaders: Record<string, string> }>('background.' + mode)?.shaders?.[mode]
