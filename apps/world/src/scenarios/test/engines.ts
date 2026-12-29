// The code of every engine, for the tests of the prepared scenarios. Two of them hear nothing from outside: the monitor is told what the test
// made up, and units go on straight lines.

import type { EngineCode, Named } from '@leitbild/scenario'
import { dispatchOver } from '../../engines/dispatch/engine.ts'
import { engine as fire } from '../../engines/fire/engine.ts'
import { engine as grid } from '../../engines/grid/engine.ts'
import { engine as guide } from '../../engines/guide/engine.ts'
import { engine as leadPlant } from '../../engines/lead-plant/engine.ts'
import { engine as log } from '../../engines/log/engine.ts'
import { engine as moment } from '../../engines/moment/engine.ts'
import { monitorOver } from '../../engines/monitor/engine.ts'
import { madeUp } from '../../engines/monitor/test/outside.ts'
import { engine as net } from '../../engines/net/engine.ts'
import { engine as planning } from '../../engines/planning/engine.ts'
import { engine as plant } from '../../engines/plant/engine.ts'
import { engine as proposals } from '../../engines/proposals/engine.ts'
import { engine as quarry } from '../../engines/quarry/engine.ts'
import { engine as rail } from '../../engines/rail/engine.ts'
import { engine as sea } from '../../engines/sea/engine.ts'
import { engine as traffic } from '../../engines/traffic/engine.ts'
import { engine as weather } from '../../engines/weather/engine.ts'
import { createDirectRoutingAdapter } from '../../routing/direct-adapter.ts'

export const ENGINES: Named<EngineCode> = { dispatch: dispatchOver(createDirectRoutingAdapter()), fire, grid, guide, 'lead-plant': leadPlant, log, moment, monitor: monitorOver(madeUp()), net, planning, plant, proposals, quarry, rail, sea, traffic, weather }
