import { dlopen, FFIType, ptr } from 'bun:ffi'

/** `process.threadCpuUsage`, for a test that holds a cost of some milliseconds to a limit. Windows counts a thread's time in ticks of
 *  15.6 ms; its count of the thread's cycles is exact, and runs at the pace of the processor's fixed clock, measured here once. */
const windowsThreadCpu = (): typeof process.threadCpuUsage => {
  const { symbols } = dlopen('kernel32.dll', {
    GetCurrentThread: { args: [], returns: FFIType.ptr },
    QueryThreadCycleTime: { args: [FFIType.ptr, FFIType.ptr], returns: FFIType.i32 },
  })
  const count = new BigUint64Array(1), at = ptr(count)
  const cycles = (): number => {
    if (symbols.QueryThreadCycleTime(symbols.GetCurrentThread(), at) === 0) throw new Error('QueryThreadCycleTime failed for this thread')
    return Number(count[0])
  }
  // The pace: the best of ten busy milliseconds, so that a moment in which another program had the core does not count.
  let perMicrosecond = 0
  for (let round = 0; round < 10; round++) {
    const from = performance.now(), before = cycles()
    while (performance.now() - from < 1) { /* busy */ }
    perMicrosecond = Math.max(perMicrosecond, (cycles() - before) / ((performance.now() - from) * 1_000))
  }
  return before => ({ user: cycles() / perMicrosecond - (before?.user ?? 0), system: 0 })
}

export const threadCpuUsage: typeof process.threadCpuUsage = process.platform === 'win32' ? windowsThreadCpu() : before => process.threadCpuUsage(before)
