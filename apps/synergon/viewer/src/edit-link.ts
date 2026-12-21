// The headers of every command this page posts. At the edit link (scene-address.ts) the page shows the scene itself, and each of
// its commands carries the link's token as Edit-Token, so that a change by mouse is stored in the scene; elsewhere (a session)
// there is no token. No other file of the page writes these headers (edit-link.test.ts reads the sources for it).

let token = "";
/** From now on this page's commands carry the scene's edit token. */
export function editWith(editToken: string) { token = editToken; }
/** Whether the page shows the scene itself, with its edit token. */
export const editing = () => token !== "";
export function commandHeaders(): Record<string, string> {
  return { "Content-Type": "application/json", "X-Synergon": "1", "X-Synergon-Client": "person", ...(token ? { "Edit-Token": token } : {}) };
}
/** A refused edit's words for a person: the server's message, the page's own sentence for a token that does not fit. */
export const EDIT_REFUSED = "This change was not kept: the edit link in this tab does not fit this scene. Open the scene link for a session of your own.";
export function refusalText(error: { code?: string; message?: string } | null | undefined, otherwise: string) {
  return error?.code === "edit_token" ? EDIT_REFUSED : error?.message || otherwise;
}
