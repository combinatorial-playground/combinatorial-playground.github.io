import { exercise } from './exercise'
import { generate } from './generator'
import type { RequestSpec, Solution } from './types'

// A worker owns one question. Only the public board is posted before submission.
let solution: Solution | undefined
self.onmessage = ({ data }: MessageEvent<RequestSpec | 'submit'>) => {
  if (data === 'submit') {
    if (solution) self.postMessage(solution)
    return
  }
  try {
    if (data.drill && data.mode !== 'Practice') throw Error('図鑑の練習専用です')
    const generated = data.drill ? exercise(data.drill, data.seed) : generate(data)
    solution = generated.solution
    self.postMessage(generated.question)
  } catch (error) {
    self.postMessage({ error: String(error) })
  }
}
