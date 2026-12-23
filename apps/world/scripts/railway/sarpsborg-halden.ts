import type { LineRecipe } from './import-line.ts'

/** What of the map is taken for Sarpsborg to Halden, and what is left out. Numbers are OpenStreetMap nodes. */
export const sarpsborgHalden: LineRecipe = {
  id: 'sarpsborg-halden', label: 'Sarpsborg to Halden',
  about: 'The Østfold line from Sarpsborg to Halden, single track with passing tracks. Left out: tracks trains do not pass on, the third track at Berg, the junction with the eastern line, and crossings without lights or barriers. Signals and sections are placed by our rule, not as in reality.',
  known: { node: 33226160, km: 109.47 }, kmhUnknown: 40,
  stations: [
    {
      id: 'sarpsborg', label: 'Sarpsborg', code: 'SBO', km: 109.47,
      tracks: [{ number: '1', from: 2124107837, to: 1336099056, through: 33226160 }, { number: '2', from: 3162841409, to: 1336099056 }, { number: '3', from: 2021296056, to: 1336098940 }],
      joints: [{ id: 'js', from: 1336099056, to: 1336098940 }],
      points: [{ opens: 'up', stem: 'line', main: 'js', side: '3' }, { opens: 'up', stem: 'js', main: '2', side: '1' }],
    },
    {
      id: 'skjeberg', label: 'Skjeberg', code: 'SKJ', km: 119.1,
      tracks: [{ number: '1', from: 1336100604, to: 1336100603, through: 5709339840 }, { number: '2', from: 1336100604, to: 1336100603, through: 2966427194 }],
      points: [{ opens: 'down', stem: 'line', main: '1', side: '2' }, { opens: 'up', stem: 'line', main: '1', side: '2' }],
    },
    {
      id: 'ingedal', label: 'Ingedal', code: 'ING', km: 126.1,
      tracks: [{ number: '1', from: 1336108232, to: 33226200, through: 5709339841 }, { number: '2', from: 1336108232, to: 33226200, through: 2966427010 }],
      points: [{ opens: 'down', stem: 'line', main: '1', side: '2' }, { opens: 'up', stem: 'line', main: '1', side: '2' }],
    },
    {
      id: 'berg', label: 'Berg', code: 'BJS', km: 130.93,
      tracks: [{ number: '1', from: 1336108256, to: 1336108217, through: 2966426891 }, { number: '2', from: 1336108256, to: 1336108217, through: 3162662125 }],
      points: [{ opens: 'down', stem: 'line', main: '1', side: '2' }, { opens: 'up', stem: 'line', main: '1', side: '2' }],
    },
    {
      id: 'halden', label: 'Halden', code: 'HLD', km: 136.64,
      tracks: [{ number: '1', from: 2312683851, to: 2312656889, through: 2957476196 }, { number: '2', from: 2312683851, to: 2312656889, through: 2312656880 }, { number: '3', from: 27462944, to: 27462936, through: 2408227312 }],
      joints: [{ id: 'jn', from: 27462944, to: 2312683851 }],
      points: [{ opens: 'down', stem: 'line', main: 'jn', side: '3' }, { opens: 'down', stem: 'jn', main: '2', side: '1' }],
    },
  ],
  between: [{ from: 1336098940, to: 1336100604 }, { from: 1336100603, to: 1336108232 }, { from: 33226200, to: 1336108256 }, { from: 1336108217, to: 27462944 }],
}
