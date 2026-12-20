import type { PluginDescriptor } from '@leitbild/contracts'

export type AgentPluginDescriptor = PluginDescriptor & { readonly description: string }

export interface WikiSourceBinding {
  readonly org: string
  readonly repo: string
  readonly branch: string
  readonly citationBase: string
  readonly manifestUrl: string
}

export interface WikiRef {
  readonly name: string
  readonly url: string
  readonly source?: WikiSourceBinding
}

/** Strict, Agents-Module metadata wrapped around the shared plugin Descriptor. */
export interface PluginManifest {
  readonly descriptor: AgentPluginDescriptor
  readonly wikis: ReadonlyArray<WikiRef>
  readonly uiExtensions: ReadonlyArray<string>
}

/** A validated deployment-scoped Agent plugin. Its id is also its tool/skill namespace. */
export interface Plugin {
  readonly id: string
  readonly dirPath: string
  readonly manifest: PluginManifest
}
