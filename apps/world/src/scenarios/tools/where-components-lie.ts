// The first part of the name of each shared component's definition. The rest of the name is the component's own, so
// "room" with "door" gives the definition room/door, in the file definitions/room/door.json.
// A component that is not named here is told by the tool and gets no definition.

const LIE: Readonly<Record<string, string>> = {
  room: 'another-scene cable-way door person room wall web-page window workstation',
  machine: 'belt-conveyor machine-part tipper-truck wheel-loader',
  harbour: `berthing-dolphin charging-tower container-feeder-ship cruising-sailing-yacht double-ended-car-ferry ferry-berth ferry-berth-right
    ferry-quay-barrier freight-container freight-container-20 freight-container-40 guard-booth guide-wall mobile-harbour-crane open-motor-boat
    portal-slewing-crane quay-gantry-crane reach-stacker security-fence sliding-gate ticket-roof toll-gantry yard-light-mast`,
  'cable-works': 'cable-hall cable-reel cable-roller-way cable-tower-122 cable-tower-153 cable-turntable cable-turntable-22 turntable-barge',
  drone: `caged-inspection-drone first-person-view-drone heavy-lift-multirotor inspection-quadcopter long-endurance-aircraft scout-ground-vehicle
    supply-ground-vehicle vtol-surveillance-aircraft`,
  railway: 'electric-regional-train',
  emergency: 'emergency-ambulance emergency-fire-engine police-patrol-car',
  road: 'family-car',
  grid: `generator-step-up-transformer halden-four-unit-grid line-end-tower norway-transmission-grid switchyard-row unit-auxiliary-transformer
    unit-connection`,
  lead: `lead-coolant-pump lead-core-assembly lead-oxygen-station lead-plant-control-building lead-plant-reactor-building lead-plant-turbine-hall
    lead-pool-vessel lead-relief-system lead-shutdown-rods live-steam-feedwater-heater spiral-tube-steam-generator vessel-air-cooling`,
  pwr: `auxiliary-building battery-cell containment-building control-rod-drive coolant-pressurizer coolant-pump-motor coolant-pump-seals
    cooling-water-heat-exchanger cooling-water-pump cooling-water-pump-motor cooling-water-pump-rotor diesel-injector emergency-diesel-generator
    feedwater-control-valve main-steam-isolation-valve main-steam-safety-valve medium-voltage-breaker motor-operated-gate-valve
    pressurizer-relief-valve pwr pwr-campus pwr-full-unit reactor-coolant-pump reactor-pressure-vessel recirculating-steam-generator
    safety-injection-accumulator safety-injection-pump service-water-pump service-water-pump-bowls service-water-pump-column
    service-water-pump-motor service-water-strainer service-water-strainer-cover switchgear-cubicle trip-throttle-valve turbine-building
    turbine-driven-feedwater-pump valve-actuator vital-battery`,
}
const firstPart = new Map(Object.entries(LIE).flatMap(([first, ids]) => ids.split(/\s+/).map(id => [id, first] as const)))

/** The name of the definition of a component, or of a type of its own as `component/type`. Undefined: it is not named above. */
export const definitionOf = (id: string): string | undefined => {
  const first = firstPart.get(id.split('/')[0]!)
  return first === undefined ? undefined : `${first}/${id}`
}
