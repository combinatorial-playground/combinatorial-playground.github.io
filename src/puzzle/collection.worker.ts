import { discover } from './collect'
import type { Encounter } from './book'

self.onmessage = ({ data }: MessageEvent<Encounter[]>) => {
  let missed = 0
  const batch = data.flatMap((e) => {
    try {
      return discover(e)
    } catch {
      missed++
      return []
    }
  })
  self.postMessage({ batch, missed })
}
