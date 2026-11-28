# 09. UI audit and redesign plan

Baseline captured on 28 Nov 2026 from the production build, at 1440×900 in headless Chromium (SwiftShader WebGL). The screenshots are in `docs/context/screenshots/before/`. The landing page was captured one viewport at a time (`landing-00` to `landing-11`), so dead space is visible.

## Findings

### Landing page (`/`)
| # | Where | Problem |
|---|---|---|
| L1 | `landing-00` hero | The 3D machine is a set of flat-shaded boxes. Doors are grey rectangles, there are no bevels, fasteners or cable carriers, the floor reads as a dark plane, and the lighting is flat. It reads as a placeholder, not a product. |
| L2 | `landing-02` (chapter "See inside") | **Broken shot:** the camera sits inside the enclosure, so the viewport is a blurred beige wall. The story's key moment shows nothing. |
| L3 | `landing-01` to `04` | Chapters change text but the scene barely changes. Nothing assembles, transforms or reveals; it is a slideshow over a static model. |
| L4 | `landing-05` | The figures section is three columns of text with half the viewport empty below (dead band of about 200 px), followed by a flat colour change. |
| L5 | `landing-06/07` | The engine lab is functional but styled as a dashboard (sliders, readouts, chart), with no staging or depth. |
| L6 | `landing-08` | The rooftop is a beige box with dark rectangles; large empty band above the section heading (about 250 px). |
| L7 | throughout | Section rhythm is uniform `py-24/32`, which creates repeated empty bands between sections. There are no transitions between sections: the background colour just switches. |
| L8 | throughout | Typography is one condensed face for everything display-related, with no scale contrast, no wide or expanded headline face and no numerals treatment. |
| L9 | tool index | Plain list rows with arrows. It reads as a sitemap, not a product showcase. |

### Plant floor (`/floor`)
| # | Problem |
|---|---|
| F1 | The shed is three flat walls with no roof structure, windows, doors, trusses or columns that read as steel. |
| F2 | The machines are the same boxy VMC; the lathe and compressor are plain boxes. |
| F3 | There are no conveyors, pipes, cable trays, racks, workers or material flow. The plant is static and empty. |
| F4 | Status is shown only by HTML labels; there is no spatial status (floor halos, beacons, heat). |
| F5 | Lighting is flat ambient with no light fixtures, no reflections and no depth. |

### CNC-04 twin (`/inspect`)
| # | Problem |
|---|---|
| T1 | Low geometric detail: box enclosure, box pendant and cabinet, flat colours, no textures. |
| T2 | No HDRI reflections and no post-processing, so metals do not read as metal. |
| T3 | Only Normal and Degraded; no stage progression, replay or fault visuals such as heat glow, sparks or emphasis. |
| T4 | It is the only machine with a twin. |

### App shell and other workspaces
| # | Problem |
|---|---|
| S1 | The top rail has 14 items and overflows ("LI…" is cut off at 1440 px). |
| S2 | Most workspaces read as dashboards: panels of numbers and charts with little motion or spatial context. |
| S3 | There is no continuous sense of the plant being alive: no activity feed, no incident story. |

## Redesign plan

Design direction: **"night-shift instrument room"**, which keeps the Plate & Tag identity but adds depth.
- Dark graphite surfaces with physically lit 3D.
- Brushed metal that reflects an HDRI.
- Emissive status light, with bloom only on emissive sources.
- Glass HUD panels only over 3D canvases.
- A more contrasted type system: an expanded, wide headline face (Archivo, variable width) against a neutral body (Geist) and Geist Mono for data. The paper tag and the aluminium plate stay as signature objects.

1. **Shared high-end 3D kit (Phase 2):**
   - Poly Haven HDRI and CC0 PBR textures.
   - Post-processing: N8AO ambient occlusion, selective bloom, SMAA, vignette.
   - Adaptive quality: drei `PerformanceMonitor` lowers the DPR and drops effects on slow devices; there is a low-end fallback.
   - Shared detailed parts: bolts, bevelled panels, cable carriers, hoses.
2. **Landing (Phase 3):** GSAP ScrollTrigger plus Lenis.
   - A pinned cinematic hero: the machine assembles and then goes x-ray, and the failing bearing ignites.
   - A pinned "signal to evidence" sequence, scrubbed and drawn from real engine data.
   - A bento of live mini-instruments.
   - A plant reveal, figures with animated counters, the cost dial and a compact close.
   - Every viewport has content or motion; checked by the viewport sweep.
3. **Twins (Phase 4):**
   - A twin viewer with a scenario framework (normal, degrading, fault, recovery), a timeline scrubber, streaming telemetry, clickable parts with telemetry panels, and x-ray, exploded and thermal views.
   - A high-detail CNC-04 and three new machines: a CNC lathe, a screw air compressor and a rooftop PV array (the Growth Lab's asset).
3. **Plant (Phase 5):**
   - A steel-portal shed with trusses, skylights, roller shutter, epoxy floor with aisle markings, cable trays and compressed-air piping.
   - Racks and pallets, animated workers and a pallet jack moving parts along the line.
   - Status halos and beacons, a floor heat-map toggle, a fly-through tour, and click-to-fly into a machine's twin.
5. **App (Phase 6):**
   - Grouped navigation to fix S1.
   - A live agent activity feed.
   - A guided incident walkthrough from tag to approval.
   - Consistent tokens and motion everywhere.

## After

The after screenshots are in `docs/context/screenshots/after/`. A side-by-side sheet is `docs/context/screenshots/before-after.png`. Mid-session progress shots, including the landing contact sheets for desktop and mobile, are in `screenshots/progress/`.

| Finding | Resolution |
|---|---|
| L1 hero placeholder machine | High-detail CNC-04 on the kit canvas with HDRI, AO, bloom, dust and an overhead spot; the machine sits below a two-line headline |
| L2 broken "see inside" shot | Camera keyframes re-cut; x-ray mode makes the shell transparent; the bearing close-up shows the glowing race and the live BPFO readout |
| L3 slideshow chapters | One pinned, scrubbed sequence: exterior, sensors, x-ray, bearing fault with sparks, then exploded |
| L4, L6, L7 dead bands | Section rhythm rebuilt; every viewport in the desktop and mobile sweeps has content or motion |
| L5, L9 dashboard-like sections | Bento of six live instruments; a pinned horizontal gallery of real twin renders; stacked decision cards |
| L8 one display face | Geist headline and body, Geist Mono for data; Barlow Condensed kept only for plates |
| F1 to F5 basic plant | Rebuilt as a steel portal-frame facility with services, racking, workers, a tote trolley, halos, beacons, heat map, tour and click-to-fly |
| T1 to T4 basic twin | CNC-04 rewritten; three new twins; 13 scenarios; x-ray, exploded and thermal views; replay |
| S1 overflowing rail | Grouped dropdown navigation and a mobile sheet |
| S2, S3 dashboards, no sense of a live plant | Agent activity feed, guided incident walkthrough, stage stories in every twin |

Known remaining dashboard-heavy pages: Energy, Import, Vision and parts of Maintenance still use the earlier panel layouts. They now share the new type and top bar; a motion pass on them is on the roadmap.
