import common from '../core/map-symbols/common.json'
export type IconName = keyof typeof common
export const isIconName = (name: string): name is IconName => Object.hasOwn(common, name)
const escape = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;')
export const iconHtml = (name: IconName, options: { size?: number; className?: string; title?: string } = {}): string => {
  const size = options.size ?? 20
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="${escape(options.className ?? '')}">${options.title ? '<title>' + escape(options.title) + '</title>' : ''}${common[name]}</svg>`
}
