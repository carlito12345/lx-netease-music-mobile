import { createContext, useContext } from 'react'

export const SceneEffectsContext = createContext(true)
export const useSceneEffectsReady = () => useContext(SceneEffectsContext)
