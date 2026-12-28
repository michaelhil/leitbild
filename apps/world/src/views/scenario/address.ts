// What the address of the page says: ?session=…&role=/desk&role=/ferry/bridge. A link with a role gives that role: the page takes it
// where the agent has not got it, and opens from the first one named (111). `component=/exercise/lorry` opens the view at that component. With
// no session it may say a scenario to start. Every view of a session is opened by the same words.
export type Address = { readonly session: string | undefined; readonly scenario: string; readonly roles: readonly string[]; readonly component: string | undefined
  /** `theme=dark`: dark, whatever the system of whoever looks says; so with `light`. */
  readonly theme: 'dark' | 'light' | undefined }

export const readAddress = (search: string): Address => {
  const said = new URLSearchParams(search), theme = said.get('theme')
  return { session: said.get('session') ?? undefined, scenario: said.get('scenario') ?? '', roles: said.getAll('role'), component: said.get('component') ?? undefined, theme: theme === 'dark' || theme === 'light' ? theme : undefined }
}
/** What the address of this page says of dark and light, for every address the page makes. */
export const themeHere = (): string | undefined => document.documentElement.dataset.theme
const andTheme = (theme: string | undefined): string[][] => (theme === undefined ? [] : [['theme', theme]])
/** The address of a session from these roles; with no session, of the list of sessions. Names stay readable in it. */
export const addressOf = (session?: string, roles: readonly string[] = [], theme?: string): string =>
  `?${new URLSearchParams([...(session === undefined ? [] : [['session', session], ...roles.map(role => ['role', role])]), ...andTheme(theme)])}`.replaceAll('%2F', '/')
/** The address of another view of a session, at one component of it, from the page of a view. */
export const addressAt = (view: string, session: string, component: string, role: string, theme?: string): string =>
  `../${encodeURIComponent(view)}/?${new URLSearchParams([['session', session], ['component', component], ['role', role], ...andTheme(theme)])}`.replaceAll('%2F', '/')
