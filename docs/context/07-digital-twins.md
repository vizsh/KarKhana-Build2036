# 07. Digital twins

A "twin" in this project is a 3D model whose parts are addressable by `componentId`, driven by a simulation that produces the same signals the diagnosis engine analyses. Visual state (motion, heat, vibration, highlight) comes from simulated quantities, never from decoration.

## Current twins (start of the redesign session)

### CNC-04: vertical machining centre (hero)

| | |
|---|---|
| Model | `components/three/VMC.tsx`: procedural VMC 850-class. Base and column, saddle and table on X rails, X ball screw with a thread texture and nut, servo motor, spindle head with the spindle, front bearing, sensors (accelerometer, thermocouple, current clamp), electrical cabinet, coolant tank, enclosure (shell) with doors and windows, control pendant, beacon. |
| Scene | `components/three/MachineScene.tsx`: lights, Lightformer environment, concrete floor, contact shadows, `CameraControls` shots (`machine`, `spindle`, `xaxis`, `panel`), sensor pins and the component label (`Html`) |
| Modes | `exterior`, `cutaway` (shell made transparent), `exploded` (parts offset by `explode` 0..1), `motion` (axis travel from `AxisTrace`, scaled ×6 to be visible), `sensors` (clickable pins), `thermal` (component colours from `thermalColor(°C)`) |
| Inputs | `SimParams` from the store (bearing wear, backlash, feed, load, rpm, stroke); the playhead for the axis cycle; the analysis for temperatures |
| Outputs | Spindle vibration and current (`simulateSpindle`), axis traces (`simulateAxis`); diagnosis, hypotheses and evidence |
| Scenarios | Normal (`NORMAL`) and Degraded (`DEGRADED`: bearing wear 0.72, backlash 48 µm); custom via the ball-screw lab sliders |
| Failure modes | Outer-race spall (BPFO), ball-screw nut preload loss (backlash), imbalance or misalignment (1x/2x), sensor problem |

### Floor props

`components/three/ShopProps.tsx` has `Lathe`, `Compressor` and `Shed`, each built from a few boxes and cylinders. `FloorScene.tsx` lays out the plant from `lib/plant.ts` floor coordinates, with nameplates and tags.

### Landing models

`components/landing/StoryScene.tsx` (VMC with a scroll camera rig) and `SunRoof.tsx` (a box shed with panel rows lit by the NOAA sun position).

## Known gaps at the start of the session (from the audit; addressed below)

- The geometry is mostly primitive boxes with flat colours; there are no bevels, fasteners, cable carriers, tooling or labels.
- There is no HDRI, PBR texture or post-processing; the lighting is flat.
- Only one machine has a real simulation. The lathe and compressor are static props.
- Scenarios are just Normal and Degraded. There is no stage progression (normal, degrading, fault, recovery) and no replay timeline.

## Shared high-end 3D kit (`components/three/kit/`, Phase 2)

| File | Provides |
|---|---|
| `quality.ts` | `useQuality` with tiers `high`, `medium` and `low`. The initial tier is guessed from cores, memory and mobile; the user can pin a tier. `TIER[t]` sets DPR, shadow size, AO, bloom and SMAA. |
| `KitCanvas.tsx` | The standard canvas: HDRI IBL (`HDRI.warehouse`, `HDRI.sky`), `PerformanceMonitor` (moves the tier on measured fps), `AdaptiveDpr`, and `EffectComposer` with N8AO, Bloom (threshold 1), AgX tone mapping, SMAA and vignette. The low tier uses tone mapping only. |
| `textures.ts` | `useFloorTextures`, `useMetalPlate` and `useCladding` (Poly Haven PBR sets, cloned per repeat); `hazardTexture()`, `pvCellTexture()` (generated) |
| `parts.tsx` | Materials `M.*` (clear-coated paint, anisotropic steel, chrome, cast iron, rubber, glass, safety colours); `Bolts`/`BoltCircle` (instanced hex bolts); `Panel` (bevelled bolted sheet); `CableCarrier` (instanced drag chain following a moving end); `Hose` (tube on a spline); `StackLight` (andon beacon with emissive bloom and blink); `LiveScreen` and `hmiFrame` (canvas-texture HMI redrawn at a set rate); `StatusHalo` (pulsing additive floor ring); `Sparks` (fault particles); `Dust` |

Emissive rule: only sources meant to glow (beacons, screens, fault heat, sparks) use emissive intensity above 1 or `toneMapped={false}`, so bloom stays selective.

## Twin viewer (`/twins/[machine]`, Phase 4)

`components/twins/TwinViewer.tsx` renders any registered twin on `KitCanvas` with glass HUD panels:

- **Left panel:** machine switcher (CNC-04, LATHE-05, COMP-06, PV-ROOF) and the scenario list with failure modes.
- **Top bar:** view modes (Exterior, X-ray, Exploded, Thermal) and a quality switch (high, medium, low; selecting pins the tier).
- **Right panel:**
  - Stage chip with the simulated time.
  - Story: what is happening, why, and what to do.
  - Alarm banner.
  - Selected-part card: health bar and temperature.
  - Channel traces: the whole run faint, the past bright, warn and alarm lines, and an "engine" badge where the DSP computed the value. Selecting a trace jumps to that time.
- **Timeline:** stage bands, a fault-severity ribbon, a draggable playhead (arrow keys work), play/pause, 1x/4x/16x (90/30/10 s per run), and stage jump chips.
- **Playback:** `u` lives in a ref advanced by rAF; React receives about 12 updates a second; the frame is `scenario.frame(u)`.
- **Deep link:** `/twins/<machine>?scenario=<id>`. `/twins` redirects to `/twins/cnc-04`.
- **Route:** the page uses `generateStaticParams` and reads `params` inside a Suspense boundary (required by Next 16 with `cacheComponents`).

## Scenario framework (`lib/twins/`)

- `types.ts` defines:
  - `TwinDef {id, name, kind, model, summary, components[], channels[], scenarios[]}`
  - `ScenarioDef {id, name, failureMode, componentId, durationH, stages[], frame(u), story}`
  - `TwinFrame {stage, channels, temps, health, faults, state, running, speed, alarm, vis}`
  - Helpers: `degradation()` (the normal, degrading, fault, recovery health curve), `stateFor()`, `ramp()`, `noise()` (deterministic).
- `registry.ts`: `TWINS`, `twinById()`, `sampleScenario(twin, scenario, n)` (cached).
- `vmc.ts`: CNC-04. Bearing and ball-screw channels are interpolated from **engine runs**: `simulateSpindle` + `spindleFeatures` at 11 wear levels, and `simulateAxis` + `axisFeatures` at 7 backlash levels.
- `others.ts`: LATHE-05, COMP-06 and PV-ROOF, with model-based channels. The PV array uses the NOAA sun position over Indore with a plane-of-array irradiance model.

## Machines and scenarios

| Twin | Model file | Scenarios (failure mode, failing component) | Key channels | Visual responses |
|---|---|---|---|---|
| **CNC-04** VMC 850-class | `components/three/VMC.tsx` (rewritten) | Front bearing spall (`cnc-04-brg-front`); Ball-screw nut wear (`cnc-04-x-nut`); Spindle chiller failure (`cnc-04-spindle`); Coolant pump wear (`cnc-04-coolant`) | Vibration RMS, envelope at BPFO, kurtosis, bearing temperature (engine); lost motion, reversal knock, servo load (engine); spindle oil temperature and Z growth; coolant flow, pump current, cutting temperature | Fault pulse on the part, heat glow above 55 C, sparks above 0.8 severity on the bearing, the spindle stops at trip, live HMI values and alarm, stack light state |
| **LATHE-05** slant-bed turning centre | `components/three/models/Lathe.tsx` | Chuck imbalance (`lathe-05-chuck`); Insert flank wear (`lathe-05-turret`); Chuck clamp pressure loss (`lathe-05-hydraulic`) | 1x vibration, runout, Ra, flank wear VB, cutting temperature, clamp pressure, pump duty, oil temperature | Chuck wobble grows with imbalance, sparks at the tool with wear, the live gauge needle follows clamp pressure, turret indexing, carriage feed |
| **COMP-06** 22 kW screw compressor | `components/three/models/Compressor.tsx` | Air leaks in the header (`comp-06-piping`); Oil cooler fouling (`comp-06-cooler`); Motor drive-end bearing (`comp-06-motor`) | Line pressure, load duty, kWh/day, leak cfm, discharge temperature, motor vibration (mm/s, ISO 10816 zones), motor temperature | Visible leak jets at couplings scale with leak rate, receiver gauge needle, spinning cooler fan, motor shake with bearing damage, trip stops the fan |
| **PV-ROOF** 13.2 kWp array | `components/three/models/PVArray.tsx` | Dust soiling (`pv-roof-array`); String 3 bypass-diode failure (`pv-roof-string-3`); Inverter thermal derating (`pv-roof-inverter`) | AC output, performance ratio, plane-of-array irradiance, hottest cell, inverter heatsink, string 3 current | True sun direction and shadows through each simulated day, dust tint and loss of gloss on the glass, a pulsing hot spot on string 3, inverter heat glow |

All models use the rig in `components/three/kit/rig.tsx`:
- `Rig` holds the context.
- `Mat` is a physical material that responds to mode, highlight, the thermal ramp, fault pulse and heat glow. It is keyed by transparency so x-ray recompiles correctly.
- `Part` is selectable and explodes outward.
- `B` and `Cyl` are geometry helpers.

X-ray turns `shell` parts to 5% opacity and draws cyan `Edges`.

## The plant (`/floor`, rebuilt in Phase 5)

`components/three/plant/Factory.tsx` with `components/three/FloorScene.tsx`, on `KitCanvas` (warehouse HDRI, AO, bloom):

- **Building:** a 28 m x 18 m steel portal-frame shed (`SHED` constant: x -3..25, z -2..16, eaves 6 m, ridge 7.6 m).
  - Instanced I-section columns, rafters, purlins and cross bracing.
  - Brick dado walls; profiled cladding (Poly Haven normal and roughness maps, grey finish).
  - Ribbon glazing, skylights and a roller shutter.
  - The front and right walls are cut down to dado height so the floor reads from outside.
- **Floor:** epoxy (CC0 normal map) with yellow aisle and bay markings, a green walkway, and hazard hatching around the compressor bay.
- **Services:** instanced high-bay lights with emissive faces (bloom), cable trays at 4.5 m with drops to each machine, and the blue compressed-air ring main with drops and FRL units.
- **Fit-out:**
  - An MCC panel line-up with indicator lamps.
  - Pallet racking with bar stock.
  - Deburr and inspection benches (stations 4 and 5 of the line model).
  - Tote crates.
- **Life:**
  - Three walking workers in hard hats and hi-vis, with procedural limb swing along aisle paths.
  - A technician standing at CNC-04.
  - A tote trolley following the bracket-line routing (lathe, drill, mill, then the benches).
- **Machines:** the twin models themselves. VMC in `low` detail for CNC-01 to CNC-03 and `hero` detail for CNC-04; `Lathe` and `Compressor` in `low` detail.
- **Status in space:** `StatusHalo` rings (pulsing for inspect, attention and stop), stack-light beacons, and a toggleable floor heat map (`HeatMap`: canvas radial gradients from simulated surface temperatures).
- **Navigation:**
  - Click-to-fly to a machine opens a plate plus a glass panel with "Open the digital twin" (CNC-04, LATHE-05, COMP-06) or "Add sensors".
  - A seven-waypoint fly-through tour, stopped by any user drag.
  - Top view and reset.
- **Labels:** nameplates are plain DOM positioned from a per-frame projection (`Projector` writes `anchors`; `FloorWorkspace` moves the elements in rAF). This replaced drei `Html` labels, whose separate React roots logged "synchronously unmount a root" warnings.

## How to add a new twin (pattern)

1. **Simulation:** add a pure module in `lib/twins/` (or `lib/engine/`) that, for a scenario and time `t`, returns the machine's state, with signals and per-component condition. Use `mulberry32` for randomness.
2. **Model:** add a procedural component in `components/twins/models/` (or `components/three/`).
   - Tag meshes with `componentId`s and register them in the plant manifest (`lib/plant.ts`) if the machine is on the floor.
   - Drive moving parts from refs in `useFrame`; read live state from a mutable object, not React state.
3. **Scenario:** register it in the scenario registry with its stages, failure mode, narrative and recommended action.
4. **Twin page:** the twin viewer renders any registered machine. Add an entry, and the viewer provides the camera, modes, timeline, telemetry panel and fault effects.
5. **Tests:** add an engine check in `scripts/engine-check.ts` (a stage produces the expected signal change) and a smoke test that the twin loads without errors.
