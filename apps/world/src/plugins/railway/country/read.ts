import { createCountryNetwork, type CountryNetwork } from '../../../engines/rail/laws/country/network.ts'
import { countryRailsSchema } from '../../../engines/rail/laws/country/schema.ts'

/** Reads a country's railway file and makes it ready for finding ways; a file of another form is refused. */
export const readCountry = async (path: string): Promise<CountryNetwork> => createCountryNetwork(countryRailsSchema.parse(await Bun.file(path).json()))
