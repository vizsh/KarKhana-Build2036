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

## Known gaps (from the audit)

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

## Phase 4 target (being built; this file is updated as it lands)

See the sections added below as each twin is upgraded or added:
- the shared scene kit
- the scenario framework (`lib/twins/*`)
- each machine's model, scenarios, failure modes, signals and visual responses

## How to add a new twin (pattern)

1. **Simulation:** add a pure module in `lib/twins/` (or `lib/engine/`) that, for a scenario and time `t`, returns the machine's state, with signals and per-component condition. Use `mulberry32` for randomness.
2. **Model:** add a procedural component in `components/twins/models/` (or `components/three/`).
   - Tag meshes with `componentId`s and register them in the plant manifest (`lib/plant.ts`) if the machine is on the floor.
   - Drive moving parts from refs in `useFrame`; read live state from a mutable object, not React state.
3. **Scenario:** register it in the scenario registry with its stages, failure mode, narrative and recommended action.
4. **Twin page:** the twin viewer renders any registered machine. Add an entry, and the viewer provides the camera, modes, timeline, telemetry panel and fault effects.
5. **Tests:** add an engine check in `scripts/engine-check.ts` (a stage produces the expected signal change) and a smoke test that the twin loads without errors.
