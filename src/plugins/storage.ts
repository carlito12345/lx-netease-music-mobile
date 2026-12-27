import AsyncStorage from '@react-native-async-storage/async-storage'
import { log } from '@/utils/log'

const partKeyPrefix = '@___PART___'
const partKeyArrPrefix = '@___PART_A___'
const partKeyPrefixRxp = /^@___PART___/
const partKeyArrPrefixRxp = /^@___PART_A___/
const keySplit = ','
const limit = 500000

let pending: Promise<unknown> = Promise.resolve()
// ponytail: serialize storage operations so chunk reads and cleanup cannot cross a newer write.
const storageTask = <T>(operation: () => Promise<T>): Promise<T> => {
  const task = pending.then(operation, operation)
  pending = task.catch(() => {})
  return task
}

const partKeys = (value: string | null): string[] => !value ? []
  : partKeyPrefixRxp.test(value) ? value.replace(partKeyPrefixRxp, '').split(keySplit)
    : partKeyArrPrefixRxp.test(value) ? JSON.parse(value.replace(partKeyArrPrefixRxp, '')) as string[] : []

const writeData = async (keys: string[], data: Array<[string, string]>) => {
  const previous = await AsyncStorage.multiGet(keys)
  // multiSet commits the values and their chunk index in one native SQLite transaction.
  // Never delete the last committed value before a replacement succeeds.
  await AsyncStorage.multiSet(data)
  const retained = new Set(data.map(([key]) => key))
  const obsolete = previous.flatMap(([, value]) => partKeys(value)).filter(key => !retained.has(key))
  if (obsolete.length) {
    try { await AsyncStorage.multiRemove(obsolete) }
    catch (e: any) { log.warn('storage obsolete chunk cleanup:', e.message) }
  }
}

const buildData = (key: string, value: any, datas: Array<[string, string]>) => {
  let valueStr = JSON.stringify(value)
  if (valueStr.length <= limit) {
    datas.push([key, valueStr])
    return
  }

  const partKeys = []
  for (let i = 0, len = Math.floor(valueStr.length / limit); i <= len; i++) {
    let partKey = `${partKeyArrPrefix}${key}${i}`
    partKeys.push(partKey)
    datas.push([partKey, valueStr.substring(i * limit, (i + 1) * limit)])
  }
  datas.push([key, partKeyArrPrefix + JSON.stringify(partKeys)])
}

// 1.4.0 之前的数据分片存储方式，存在key的内容与分隔符冲突的问题
// 1.4.0 开始改用数组存储，不再使用分隔符的方式
const handleGetDataOld = async <T>(partKeys: string): Promise<T> => {
  const keys = partKeys.replace(partKeyPrefixRxp, '').split(keySplit)

  return AsyncStorage.multiGet(keys).then((datas) => {
    return JSON.parse(datas.map((data) => data[1]).join(''))
  })
}

const handleGetData = async <T>(partKeys: string): Promise<T> => {
  if (partKeys.startsWith(partKeyPrefix)) return handleGetDataOld<T>(partKeys)

  const keys = JSON.parse(partKeys.replace(partKeyArrPrefixRxp, '')) as string[]
  return AsyncStorage.multiGet(keys).then((datas) => {
    return JSON.parse(datas.map((data) => data[1]).join(''))
  })
}

export const saveData = async (key: string, value: any) => {
  const datas: Array<[string, string]> = []
  buildData(key, value, datas)

  return storageTask(async () => {
    try { await writeData([key], datas) }
    catch (e: any) { log.error('storage error[saveData]:', key, e.message); throw e }
  })
}

export const getData = <T = unknown>(key: string): Promise<T | null> => storageTask(async () => {
  let value: string | null
  try {
    value = await AsyncStorage.getItem(key)
  } catch (e: any) {
    // error reading value
    log.error('storage error[getData]:', key, e.message)
    throw e
  }
  if (value && (partKeyPrefixRxp.test(value) || partKeyArrPrefixRxp.test(value))) {
    return handleGetData<T>(value)
  } else if (value == null) return value
  return JSON.parse(value)
})

export const removeData = (key: string) => storageTask(async () => {
  let value: string | null
  try {
    value = await AsyncStorage.getItem(key)
  } catch (e: any) {
    // error reading value
    log.error('storage error[removeData]:', key, e.message)
    throw e
  }
  if (value) {
    if (partKeyPrefixRxp.test(value)) {
      let partKeys = value.replace(partKeyPrefixRxp, '').split(keySplit)
      partKeys.push(key)
      try {
        await AsyncStorage.multiRemove(partKeys)
      } catch (e: any) {
        // remove error
        log.error('storage error[removeData]:', key, e.message)
        throw e
      }
      return
    } else if (partKeyArrPrefixRxp.test(value)) {
      let partKeys = JSON.parse(value.replace(partKeyArrPrefixRxp, '')) as string[]
      partKeys.push(key)
      try {
        await AsyncStorage.multiRemove(partKeys)
      } catch (e: any) {
        // remove error
        log.error('storage error[removeData]:', key, e.message)
        throw e
      }
      return
    }
  }

  try {
    await AsyncStorage.removeItem(key)
  } catch (e: any) {
    // remove error
    log.error('storage error[removeData]:', key, e.message)
    throw e
  }
})

export const getAllKeys = () => storageTask(async () => {
  let keys
  try {
    keys = await AsyncStorage.getAllKeys()
  } catch (e: any) {
    // read key error
    log.error('storage error[getAllKeys]:', e.message)
    throw e
  }

  return keys
})

export const getDataMultiple = <T extends readonly string[]>(keys: T) => storageTask(async () => {
  type RawData = { [K in keyof T]: [T[K], string | null] }
  let datas: RawData
  try {
    datas = (await AsyncStorage.multiGet(keys)) as RawData
  } catch (e: any) {
    // read error
    log.error('storage error[getDataMultiple]:', e.message)
    throw e
  }
  const promises: Array<Promise<ReadonlyArray<[unknown | null]>>> = []
  for (const [, value] of datas) {
    if (value && (partKeyPrefixRxp.test(value) || partKeyArrPrefixRxp.test(value))) {
      promises.push(handleGetData(value))
    } else {
      promises.push(Promise.resolve(value ? JSON.parse(value) : value))
    }
  }
  return Promise.all(promises).then((values) => {
    return datas.map(([key], index) => [key, values[index]]) as { [K in keyof T]: [T[K], unknown] }
  })
})

export const saveDataMultiple = async (datas: Array<[string, any]>) => {
  const allData: Array<[string, string]> = []
  for (const [key, value] of datas) {
    buildData(key, value, allData)
  }
  return storageTask(async () => {
    try { await writeData(datas.map(([key]) => key), allData) }
    catch (e: any) { log.error('storage error[saveDataMultiple]:', e.message); throw e }
  })
}

export const removeDataMultiple = (keys: string[]) => storageTask(async () => {
  if (!keys.length) return
  const datas = await AsyncStorage.multiGet(keys)
  let allKeys = []
  for (const [key, value] of datas) {
    allKeys.push(key)
    if (value) {
      if (partKeyPrefixRxp.test(value)) {
        allKeys.push(...value.replace(partKeyPrefixRxp, '').split(keySplit))
      } else if (partKeyArrPrefixRxp.test(value)) {
        allKeys.push(...(JSON.parse(value.replace(partKeyArrPrefixRxp, '')) as string[]))
      }
    }
  }
  try {
    await AsyncStorage.multiRemove(allKeys)
  } catch (e: any) {
    // remove error
    log.error('storage error[removeDataMultiple]:', e.message)
    throw e
  }
})

export const clearAll = () => storageTask(async () => {
  try {
    await AsyncStorage.clear()
  } catch (e: any) {
    // clear error
    log.error('storage error[clearAll]:', e.message)
    throw e
  }
})

export { useAsyncStorage } from '@react-native-async-storage/async-storage'
