/** Vite's way to find code by its name in a folder: what the pages use of it. */
interface ImportMeta {
  glob<T>(pattern: string | readonly string[], options: { readonly eager: true; readonly import?: string }): Record<string, T>
  glob<T>(pattern: string | readonly string[], options: { readonly import: string }): Record<string, () => Promise<T>>
}
