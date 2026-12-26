import { priorityLevels, type AlertState, type Priority } from '../../../core/model/alerts.ts'
import type { ObjectId } from '../../../core/model/ids.ts'
import type { OperationalObject } from '../../../core/model/object.ts'
import type { IsoTimestamp } from '../../../core/model/time.ts'

// The alert read model (plan v3.1 §2.2, §2.7; architecture A6): pure over the
// core alert slot, so the main app, the server and later the embed read alerts
// alike. It imports no plugin. Words for objects come from presentation; a
// group's heading is its object's label, never a raw id (R21, R32: group
// words come in P2).

export type AlertRowState = 'active-unack' | 'active-ack' | 'returned-unack'

export interface AlertRow {
  /** objectId|alertId */
  readonly key: string
  readonly objectId: ObjectId
  readonly objectLabel: string
  readonly pluginId: string
  readonly categoryId: string
  /** `label`: the subject group's name where its plugin declares the group as one of its object's elements (a sample adds it). */
  readonly group: { readonly objectId: ObjectId; readonly subjectGroup?: string; readonly label?: string }
  /** Unmodified, facets included. */
  readonly alert: AlertState
  /** null: "priority not declared"; nothing derives one from `severity` (R1). */
  readonly priority: Priority | null
  readonly state: AlertRowState
  /** null where the record names no clock: "time unknown". */
  readonly raised: { readonly at: IsoTimestamp; readonly clock: 'simulation' | 'wall' } | null
  /**
   * Where the alert is expected after a first-out and still inside its declared window (W2.3): the first-out's label.
   * A drawn item whose every active alert is expected takes a neutral dashed outline, not a frame.
   */
  readonly expected?: { readonly after: string }
  // What a sample adds from its plugin's annunciation (annunciated.ts), read with the alert slot, never stored.
  /** Its limit and what it does, as a chip names them ("LO-LO · RX TRIP"), or what it watches ("NOT RUN · ALM"). */
  readonly tag?: string
  /** The first-out group it is annunciated in, by its label ("RX TRIP"), and the elements the group's actuations stop. */
  readonly action?: { readonly label: string; readonly ends?: ReadonlyArray<string> }
  /** Its category (its plugin's annunciator system) and the place its plugin declares it in. */
  readonly category?: { readonly id: string; readonly label: string; readonly order: number }
  /** On one of its object's own states (a safety function's status, its mode): a challenge to the object as a whole. */
  readonly ownState?: true
  /** Unacknowledged and its plugin lets a person acknowledge it: the command that does (W2.7). */
  readonly acknowledge?: { readonly capabilityId: string; readonly input: Readonly<Record<string, string | number | boolean>> }
}

export type AlertObject = Pick<OperationalObject, 'id' | 'pluginId' | 'lifecycle' | 'alerts'>

export interface AlertPresentation {
  readonly label: string
  readonly categoryId: string
}

/** Returned to normal and acknowledged is no longer an alert; a plugin removes such a record. */
const rowState = (alert: AlertState): AlertRowState | null =>
  alert.returned === true ? (alert.acknowledged ? null : 'returned-unack') : alert.acknowledged ? 'active-ack' : 'active-unack'

/** Every alert of the objects still open (resolved and removed objects are closed, V18), in scene object order, then each object's own order. */
export const alertRows = <T extends AlertObject>(objects: ReadonlyArray<T>, present: (object: T) => AlertPresentation): ReadonlyArray<AlertRow> =>
  objects.filter(object => object.alerts.length > 0 && object.lifecycle !== 'resolved' && object.lifecycle !== 'removed').flatMap(object => {
    const presented = present(object)
    return object.alerts.flatMap((alert): ReadonlyArray<AlertRow> => {
      const state = rowState(alert)
      if (state === null) return []
      const subjectGroup = alert.subject !== undefined && 'group' in alert.subject ? alert.subject.group : undefined
      return [{
        key: `${object.id}|${alert.id}`,
        objectId: object.id,
        objectLabel: presented.label,
        pluginId: object.pluginId,
        categoryId: presented.categoryId,
        group: subjectGroup === undefined ? { objectId: object.id } : { objectId: object.id, subjectGroup },
        alert,
        priority: alert.priority ?? null,
        state,
        raised: alert.clock === undefined ? null : { at: alert.raisedAt, clock: alert.clock },
      }]
    })
  })

/** The element or group a row's alert is on, as its record names it. */
export const subjectOf = (row: AlertRow): string | undefined => row.alert.subject === undefined ? undefined : 'element' in row.alert.subject ? row.alert.subject.element : row.alert.subject.group

export const groupKey = (row: AlertRow): string => row.group.subjectGroup === undefined ? row.group.objectId : `${row.group.objectId}|${row.group.subjectGroup}`

/** Undeclared lowest: no rule ranks an alert by its `severity` (R1). */
export const priorityRank = (priority: Priority | null): number => priority === null ? -1 : priorityLevels.indexOf(priority)

/** Simulation time in ms; a wall or absent clock cannot be placed on the scene's axis. */
export const simulationMs = (row: AlertRow): number | null => row.raised?.clock === 'simulation' ? Date.parse(row.raised.at) : null

/** Standing alarms and advisories never ask for attention (R43): they never count as unacknowledged nor hold a row. */
export const asksAttention = (row: AlertRow): boolean => row.alert.standing !== true && row.alert.advisory !== true

/** Whether a row is unacknowledged and asks for attention: standing alarms and advisories never count as unacknowledged (R43). */
export const unacknowledged = (row: AlertRow): boolean => row.state !== 'active-ack' && asksAttention(row)

/** The alarms of a view: how many are unacknowledged, and how many somebody acknowledged that are still there, however long; an advisory is neither. */
export const alarmCounts = (rows: ReadonlyArray<AlertRow>): { readonly unacknowledged: number; readonly acknowledged: number } => {
  const alarms = rows.filter(row => row.priority !== 'none' && row.alert.advisory !== true)
  return { unacknowledged: alarms.filter(unacknowledged).length, acknowledged: alarms.filter(row => row.state === 'active-ack').length }
}

/** Worst first (R12): what asks no attention last, then by priority, then the latest raised, unknown times after known ones. */
export const worstFirst = (left: AlertRow, right: AlertRow): number =>
  Number(!asksAttention(left)) - Number(!asksAttention(right))
  || priorityRank(right.priority) - priorityRank(left.priority)
  || (simulationMs(right) ?? -Infinity) - (simulationMs(left) ?? -Infinity)
  || left.key.localeCompare(right.key)

export const stateWords = (row: AlertRow): string =>
  row.state === 'active-unack' ? 'unacknowledged'
    : row.state === 'returned-unack' ? 'returned · unacknowledged'
      : row.alert.acknowledgedBy === 'ai' ? 'acknowledged by Assistant'
        : row.alert.acknowledgedBy === 'system' ? 'acknowledged by system' : 'acknowledged'

export const raisedWords = (row: AlertRow, simulationTime: (at: IsoTimestamp) => string): string =>
  row.raised?.clock === 'simulation' ? simulationTime(row.raised.at) : 'time unknown'
