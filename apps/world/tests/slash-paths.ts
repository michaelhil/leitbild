// node:path with "/" on every platform, for tests that read this repository's own source files and name them as Git does.
import * as path from 'node:path'

const slashed = (text: string): string => text.replaceAll('\\', '/')
export const { basename, extname } = path
export const dirname = (file: string): string => slashed(path.dirname(file))
export const join = (...parts: string[]): string => slashed(path.join(...parts))
export const relative = (from: string, to: string): string => slashed(path.relative(from, to))
export const resolve = (...parts: string[]): string => slashed(path.resolve(...parts))
