// Some things are one for the whole Deployment: AI providers and their keys,
// Skills, Scripts, places, plugins, logging. There is no login, so anybody who
// opens the site could change them for everybody. They are therefore closed,
// on every installation, until its operator opens them in the environment.
export const sharedChangesOpen = (): boolean => process.env.LEITBILD_SHARED_CHANGES === '1'

export const SHARED_CHANGES_CLOSED = {
  code: 'shared_changes_closed',
  error: 'This is the same for everybody on this site and cannot be changed here.',
} as const
