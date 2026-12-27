import type { ParametricBand } from './equalizer'

export const responseSampleRate = 48000

// Match LxEqualizerAudioProcessor's Audio EQ Cookbook biquads at the plotted sample rate.
function coefficients({ type, frequency, gain, q }: ParametricBand, sampleRate: number) {
  const angle = 2 * Math.PI * frequency / sampleRate
  const sine = Math.sin(angle)
  const cosine = Math.cos(angle)
  const amplitude = Math.pow(10, gain / 40)
  const alpha = sine / (2 * q)
  const a0 = 1 + alpha
  const a1 = -2 * cosine
  const a2 = 1 - alpha
  switch (type) {
    case 'peak':
      return [1 + alpha * amplitude, a1, 1 - alpha * amplitude, 1 + alpha / amplitude, a1, 1 - alpha / amplitude]
    case 'lowShelf': {
      const sum = amplitude + 1
      const difference = amplitude - 1
      const transition = sine * Math.sqrt(2 * amplitude)
      return [
        amplitude * (sum - difference * cosine + transition),
        2 * amplitude * (difference - sum * cosine),
        amplitude * (sum - difference * cosine - transition),
        sum + difference * cosine + transition,
        -2 * (difference + sum * cosine),
        sum + difference * cosine - transition,
      ]
    }
    case 'highShelf': {
      const sum = amplitude + 1
      const difference = amplitude - 1
      const transition = sine * Math.sqrt(2 * amplitude)
      return [
        amplitude * (sum + difference * cosine + transition),
        -2 * amplitude * (difference + sum * cosine),
        amplitude * (sum + difference * cosine - transition),
        sum - difference * cosine + transition,
        2 * (difference - sum * cosine),
        sum - difference * cosine - transition,
      ]
    }
    case 'highPass': return [(1 + cosine) / 2, -(1 + cosine), (1 + cosine) / 2, a0, a1, a2]
    case 'lowPass': return [(1 - cosine) / 2, 1 - cosine, (1 - cosine) / 2, a0, a1, a2]
    case 'bandPass': return [alpha, 0, -alpha, a0, a1, a2]
  }
}

// Keep one plot grid, never song/audio data. Compare values to support caller mutation.
let plotGrid: { rate: number, frequencies: number[], basis: Float64Array } | undefined
export function equalizerResponse(bands: ParametricBand[], frequencies: number[], sampleRate = responseSampleRate) {
  const filters = bands.filter(band => band.frequency < sampleRate / 2).map(band => coefficients(band, sampleRate))
  if (!plotGrid || plotGrid.rate !== sampleRate || plotGrid.frequencies.length !== frequencies.length || frequencies.some((value, index) => value !== plotGrid!.frequencies[index])) {
    const basis = new Float64Array(frequencies.length * 4)
    for (let i = 0; i < frequencies.length; i++) {
      const angle = 2 * Math.PI * frequencies[i] / sampleRate, offset = i * 4
      basis[offset] = Math.cos(angle); basis[offset + 1] = Math.sin(angle)
      basis[offset + 2] = Math.cos(2 * angle); basis[offset + 3] = Math.sin(2 * angle)
    }
    plotGrid = { rate: sampleRate, frequencies: [...frequencies], basis }
  }
  const basis = plotGrid.basis, result = new Array<number>(frequencies.length)
  for (let i = 0; i < result.length; i++) {
    const offset = i * 4, cos = basis[offset], sin = basis[offset + 1], cos2 = basis[offset + 2], sin2 = basis[offset + 3]
    let sum = 0
    for (let j = 0; j < filters.length; j++) {
      const c = filters[j], realB = c[0] + c[1] * cos + c[2] * cos2, imagB = c[1] * sin + c[2] * sin2
      const realA = c[3] + c[4] * cos + c[5] * cos2, imagA = c[4] * sin + c[5] * sin2
      sum += 10 * Math.log10(Math.max(1e-24, (realB * realB + imagB * imagB) / (realA * realA + imagA * imagA)))
    }
    result[i] = sum
  }
  return result
}
