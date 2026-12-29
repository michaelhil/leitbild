// Under a finger what is pressed is large enough, also where a panel says a height of its own.
import { expect, test } from 'bun:test'
import { join } from 'node:path'
import { compile } from 'svelte/compiler'

const SRC = join(import.meta.dir, '../..')
/** How strong a selector is: classes, attributes and the like, then elements. What lies in `:is` and `:not` is counted as its strongest, one of each. */
const strength = (selector: string): number => {
  const outer = selector.replace(/:(is|not|has|where)\((?:[^()]|\([^()]*\))*\)/g, '.x'), classes = (outer.match(/[.[]|(?<!:):(?!:)/g) ?? []).length
  return classes * 100 + (outer.match(/(^|[\s>+~])[a-z]/g) ?? []).length
}
const heights = (css: string): readonly { readonly selector: string; readonly px: number }[] =>
  [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].flatMap(([, selectors, body]) => { const px = /min-height:\s*(\d+)px/.exec(body!)?.[1]; return px === undefined ? [] : selectors!.split(/,(?![^(]*\))/).map(selector => ({ selector: selector.trim(), px: Number(px) })) })

test('the rule for a finger is stronger than each height that a panel or a part of the page says for a button', async () => {
  const page = await Bun.file(join(SRC, 'views/scenario/page.css')).text(), coarse = page.slice(page.indexOf('@media (pointer: coarse)')), rule = heights(coarse.slice(coarse.indexOf('{') + 1)).find(({ px }) => px === 44)!
  expect(rule.selector).toStartWith('.page.page.page ')
  const own: string[] = []
  for (const file of new Bun.Glob('{views/scenario,engines/*}/**/*.svelte').scanSync({ cwd: SRC })) {
    const { css } = compile(await Bun.file(join(SRC, file)).text(), { filename: file, generate: 'client' })
    for (const { selector, px } of heights(css?.code ?? '')) if (px < 44 && /(button|select|input|summary)(?![\w-])/.test(selector) && strength(selector) >= strength(rule.selector)) own.push(`${file}: ${selector}`)
  }
  expect(own).toEqual([])
})
test('a mark is pressed over 44 pixels, and one of very many alike is not', async () => {
  const page = await Bun.file(join(SRC, 'views/scenario/page.css')).text(), [, size, border] = /\.mark \{[^}]*?height: (\d+)px;[^}]*?border: (\d+)px/.exec(page)!, [, more] = /\.mark:not\(\.dot\)::before \{[^}]*inset: -(\d+)px/.exec(page)!
  expect(Number(size) - 2 * Number(border) + 2 * Number(more)).toBeGreaterThanOrEqual(44)
})
