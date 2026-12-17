// A child World starts (an engineering worker, the plant's unit) is expendable; World is not. The child marks itself the first
// process to go when memory runs out (a process may raise its own out-of-memory score without privileges) and gives the
// processor to World (a higher niceness), then becomes the command itself, so its process id stays the one World watches.
// Where there is no /proc (macOS) only the niceness applies. The World unit's OOMPolicy=continue keeps World running when the
// kernel kills such a child; World then fails that one job or engine, as for any other death of the child.

/** The highest out-of-memory score: the kernel picks this process before any other in the unit. */
const outOfMemoryScore = 1000
/** How much lower than World's the child's scheduling priority is (niceness 0 to 19). */
const nicenessStep = 10

export const expendableChild = (command: ReadonlyArray<string>): string[] => {
  if (command.length === 0) throw new Error('A child process needs a command')
  return ['/bin/sh', '-c', `{ echo ${outOfMemoryScore} > /proc/self/oom_score_adj; } 2>/dev/null; exec /usr/bin/nice -n ${nicenessStep} "$@"`, 'sh', ...command]
}
