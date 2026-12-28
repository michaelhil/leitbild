// A difference of two temperatures is no temperature: a display says it in kelvin, to a tenth, whatever unit its definition names for it.
// Today's code of numbers and drawings knows such a difference only in degrees Celsius. It stays as it is: it is told that unit, which has
// the same size, and the sign of the unit is written here. Pure.
import { type Quantity, numberText, unitSymbol } from '../../core/observation/model.ts'

type Measured = { readonly unit: string; readonly quantity: Quantity }
export const isDifference = ({ quantity }: Measured): boolean => quantity === 'temperature-difference'
/** What today's code of numbers is told as the unit. */
const toldUnit = (one: Measured): string => (isDifference(one) ? 'degC' : one.unit)
export const toldAs = <T extends Measured>(one: T): T => ({ ...one, unit: toldUnit(one) })
/** A number as a display writes it: at its decimals, without its unit. */
export const numberIn = (value: number, one: Measured, decades = false): string => numberText(value, toldUnit(one), one.quantity, decades)
/** The sign of its unit, empty where it has none. */
export const signOf = (one: Measured): string => (isDifference(one) ? 'K' : unitSymbol(one.unit))
