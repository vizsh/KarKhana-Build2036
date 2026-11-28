# 12. A prototype that sells itself

The prototype will often be opened by people who will never see it presented: judges between sessions, investors forwarded a link, an MSME owner on a phone. It has to explain itself, show its value in numbers, and feel like watching a product film, while staying the real, working app. Every idea below drives the live app with real engine numbers. Nothing is a mock-up video of features that do not exist.

Status: **Built** (in this round), **Next**, **Later**.

## 1. The film: autopilot mode (Built)
A self-running, narrated story that drives the real app the way a person would. A visible cursor moves to buttons and clicks them, pages scroll smoothly, captions explain each step, and chapter cards mark the story beats. It runs for about three minutes:

1. **The plant.** The landing hero scrolls itself: the machine goes x-ray and the bearing fails.
2. **Six machines, one failing.** The floor fly-through ends on CNC-04.
3. **Inside the machine.** The twin replays the bearing spall from first impact to fault.
4. **The evidence.** The stethoscope view plays the defect sound, and the 3D waterfall shows the fault ridge growing.
5. **The diagnosis.** The guided walkthrough steps itself.
6. **The decision.** Planned against breakdown, in rupees.
7. **The approval.** The owner taps approve on the phone view.
8. **Beyond maintenance.** OEE replays the day; the demand guard flattens the peak; the carbon ledger counts grams per bracket.
9. **Before and after.** The impact page counts up what one month at Demo Plant 01 looks like with and without Karkhana.

**Controls:** pause, skip a chapter, exit (Esc), and narration on or off. Narration uses the browser's speech synthesis.
**Entry points:**
- "Watch it work" on the landing hero.
- "Watch the story" in the top bar and the command palette.
- `/?autoplay=1` as a shareable link that starts the film directly.

## 2. Before and after, in numbers (Built)
`/story`: one month at Demo Plant 01, without and with Karkhana, as two animated lanes. Counters tick as the month plays, and every figure comes from the engines:
- **Bearing failure:** the breakdown cost against the planned repair, from `decide()`.
- **Lost parts:** from the line model, a 30-hour CNC-04 outage against a Sunday repair.
- **CNC-04 OEE:** degraded against healthy, from the shift simulation.
- **Demand charges:** the peak with and without staggered restarts.
- **Compressed-air leaks and idle running:** from the energy opportunities.
- **Carbon:** the kWh avoided × the grid factor.

The page ends with one figure, rupees a year back in the business. It also shows exactly which assumptions produced it.

## 3. Attract mode (Built)
If a landing-page visitor has not interacted for 25 seconds, a quiet prompt offers the three-minute story, which suits a link left open on a stall screen.

## 4. Ideas for next
| Idea | Why it sells | Status |
|---|---|---|
| Chapter deep links (`?autoplay=1&chapter=5`) | Send an investor straight to the money moment | Next |
| Recorded film | Record the autopilot with Playwright's video capture on a real GPU and publish it as an MP4 for the README, social media and the submission form | Next |
| Persona tours | Three short films: the owner (money, approval in Hindi), the supervisor (evidence, OEE), the evaluator (architecture, honesty) | Next |
| "Bring your own plant" | Enter machine count, kW, tariff and shifts, and the before/after page recomputes for the visitor's shop | Next |
| Hindi narration track | The same film narrated in Hindi for owners | Next |
| Live challenge | "Find the failing machine in 30 seconds": a gamified first visit on the floor | Later |
| Shareable result cards | One-click images of a before/after result or a twin moment, sized for WhatsApp | Later |
| Kiosk loop | The andon board alternating with the film on an expo TV | Later |

## How it is built
- `lib/demo/script.ts`: the story as data. Each chapter has a route, a caption, narration and steps: `wait`, `click` (by accessible name), `scroll`, `range` (set a slider through the native setter so React sees it), `call` (store actions) and `smoothScroll`.
- `components/demo/Autopilot.tsx`: the runner, mounted in the layout. It handles navigation, waits for targets, moves the cursor, plays the click ripple, shows captions and chapter cards, and offers pause, skip and narration. It respects reduced motion by showing captions without the moving cursor.
- `components/story/StoryWorkspace.tsx`: the before/after page.
