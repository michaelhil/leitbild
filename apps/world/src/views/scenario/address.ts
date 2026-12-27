// What the address of the page says: ?session=…&role=/desk&role=/ferry/bridge. A link with a role gives that role: the page takes it
// where the agent has not got it, and opens from the first one named (111). With no session it may say a scenario to start.
export type Address = { readonly session: string | undefined; readonly scenario: string; readonly roles: readonly string[] }

export const readAddress = (search: string): Address => {
  const said = new URLSearchParams(search)
  return { session: said.get('session') ?? undefined, scenario: said.get('scenario') ?? '', roles: said.getAll('role') }
}
/** The address of a session from these roles; with no session, of the list of sessions. Names stay readable in it. */
export const addressOf = (session?: string, roles: readonly string[] = []): string =>
  session === undefined ? '?' : `?${new URLSearchParams([['session', session], ...roles.map(role => ['role', role])])}`.replaceAll('%2F', '/')
