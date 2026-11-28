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
- `/?autoplay=1` as a shareable link that starts the film directly, with optional `tour`, `chapter`, `lang` and `loop`.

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

## 4. Round two (Built)
| Idea | What it does | Status |
|---|---|---|
| Recorded film | `public/film/karkhana-story.mp4`, recorded headless with Playwright and converted with ffmpeg | Built |
| Persona tours | Four films from the same chapters: the full story, the owner (money, approval, savings), the supervisor (evidence, twin, OEE), the evaluator (twin, live API, verifiable record). Picked from "Pick your tour" on the landing page | Built |
| Hindi track | Every chapter has a Hindi title, caption and narration. Toggle in the caption bar or on the tour picker; narration uses a hi-IN voice when the browser has one | Built |
| Chapter deep links | `/?autoplay=1&tour=owner&chapter=2&lang=hi`. The link button in the caption bar copies the link to the current chapter | Built |
| Bring your own plant | `/story`: enter machines, contribution per hour, hours down, breakdowns a month, tariff and demand charge. The repair model reruns; energy and demand scale by machine count | Built |
| Shareable result card | "Share this result" draws a 1080x1350 PNG and opens the share sheet, or downloads it | Built |
| Live challenge | "Spot the fault" on the floor: find the failing machine in 30 seconds, with hints on a wrong pick | Built |
| Kiosk loop | `/andon?kiosk=1`: the board shows for 30 s, then the film plays, returns to the board for 45 s, and loops. Add `&lang=hi` for Hindi | Built |

## How it is built
- `lib/demo/script.ts`: the story as data, with `TOURS` choosing chapters by id. Each chapter has a Hindi track and a route, a caption, narration and steps: `wait`, `click` (by accessible name), `scroll`, `range` (set a slider through the native setter so React sees it), `call` (store actions) and `smoothScroll`.
- `components/demo/Autopilot.tsx`: the runner, mounted in the layout. It handles navigation, waits for targets, moves the cursor, plays the click ripple, shows captions and chapter cards, and offers pause, skip and narration. It respects reduced motion by showing captions without the moving cursor.
- `components/story/StoryWorkspace.tsx`: the before/after page.
