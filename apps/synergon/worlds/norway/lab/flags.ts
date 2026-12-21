// The lab's command lines, read the same way by every program here: a flag a program does not know is refused, with its usage, instead of being passed
// over (a sweep once took `--help` for a go and started), and `--help` (or -h) shows the usage and runs nothing.

export interface Spec { /** Flags followed by a value. */ values?: readonly string[]; /** Flags that stand alone. */ switches?: readonly string[]; /** Of the values, those that may come more than once. */ repeat?: readonly string[] }
export interface Read { opt: (flag: string) => string | undefined; all: (flag: string) => string[]; has: (flag: string) => boolean; /** The words that are not flags, in their order. */ rest: string[]; help: boolean; wrong: string[] }

/** The command line read against the spec, nothing done: what was given, whether help was asked, and what is wrong with it. */
export function read(spec: Spec, argv: readonly string[]): Read {
  const values = new Set(spec.values), switches = new Set(spec.switches), repeat = new Set(spec.repeat), got = new Map<string, string[]>(), rest: string[] = [], wrong: string[] = [];
  let help = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === "--help" || a === "-h") help = true;
    else if (!a.startsWith("--")) rest.push(a);
    else if (switches.has(a)) got.set(a, [""]);
    else if (values.has(a)) {
      const v = argv[i + 1];
      if (v === undefined || v.startsWith("--")) { wrong.push(`${a} needs a value`); continue; }
      if (got.has(a) && !repeat.has(a)) wrong.push(`${a} is given twice`);
      got.set(a, [...(got.get(a) ?? []), v]); i++;
    } else wrong.push(`${a} is not a flag of this program`);
  }
  return { opt: (f) => got.get(f)?.at(-1), all: (f) => got.get(f) ?? [], has: (f) => got.has(f), rest, help, wrong };
}

/** This program's command line: on --help the usage and exit 0, on a wrong flag what is wrong, the usage and exit 2. */
export function flags(usage: string, spec: Spec, argv: readonly string[] = process.argv.slice(2)): Read {
  const r = read(spec, argv);
  if (r.help) { console.log(usage); process.exit(0); }
  if (r.wrong.length) { console.error(`${r.wrong.join("; ")}\n${usage}`); process.exit(2); }
  return r;
}
