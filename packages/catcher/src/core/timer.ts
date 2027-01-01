/** Largest delay supported by `setTimeout`; anything above it would fire almost immediately. */
export const MAX_TIMER_DELAY = 2 ** 31 - 1

/** Resolves after the delay, or as soon as the signal is aborted. */
export function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve()
    const finish = () => {
      clearTimeout(timer)
      signal.removeEventListener('abort', finish)
      resolve()
    }
    const timer = setTimeout(finish, Math.min(ms, MAX_TIMER_DELAY))
    signal.addEventListener('abort', finish)
  })
}
