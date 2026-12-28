// What a release tells the page of its files (window.PUBLIC, ../release.ts), handed on to the visitor's page whole: all of it but the site of the
// sessions, which is this page's own. So what a release tells more one day (as `sets`, the files of the places with things of their own, under the
// names the release gave them) reaches the page without being named here; left out, the page asked for `places/<name>`, which no release holds.
export const handedOn = <T extends { readonly sessions: string }, P>(told: T, level: number, places: P): Omit<T, "sessions"> & { level: number; places: P; told: false } => { const { sessions: _, ...files } = told; return { ...files, level, places, told: false }; };
