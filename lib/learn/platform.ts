/* A map of the prototype for the assistant's platform guide: every page, what it is for, and how to use it. */

export type Page = { path: string; name: string; what: string; use: string; keys: string[] };

export const PAGES: Page[] = [
  { path: "/", name: "Landing", what: "The story of the product, the guided tours and the self-running film.", use: "Pick a tour (owner, supervisor, evaluator) or press Watch it work.", keys: ["home", "landing", "start", "film", "tour"] },
  { path: "/floor", name: "Factory floor", what: "The shed in 3D with all six machines, their tags, a heat map and a fly-through.", use: "Click a machine to fly to it; turn on Heat map; try Spot the fault.", keys: ["floor", "plant", "factory", "machines", "3d", "heat map", "shop"] },
  { path: "/twins/cnc-04", name: "Digital twins", what: "Four machines in detail with 13 failure scenarios replayed from normal to fault.", use: "Choose a machine and scenario, switch to X-ray or Exploded, drag the timeline.", keys: ["twin", "digital twin", "x-ray", "exploded", "scenario"] },
  { path: "/live", name: "Live console", what: "Rolling vibration for every machine, an oscilloscope, and the packets real devices have sent.", use: "Watch Device ingest; post data with the ESP32 firmware or scripts/device-sim.ts.", keys: ["live", "real time", "device", "esp32", "ingest", "oscilloscope", "api"] },
  { path: "/oee", name: "OEE", what: "Availability, performance and quality per machine from the current clamp alone.", use: "Replay the day; toggle check against truth; read the six big losses.", keys: ["oee", "productivity", "efficiency", "losses"] },
  { path: "/flow", name: "Line flow", what: "A five-station line model that shows bottlenecks and parts lost to a breakdown.", use: "Play the line; edit stations; see the cost of a CNC-04 stop.", keys: ["line", "flow", "bottleneck", "throughput", "parts lost"] },
  { path: "/andon", name: "Andon board", what: "A big-screen board for the shop TV: tiles, OEE, the live incident and an agent ticker.", use: "Open on a TV; add ?kiosk=1 to alternate with the film.", keys: ["andon", "tv", "board", "kiosk"] },
  { path: "/energy", name: "Energy", what: "Where every kWh goes, leaks and idle running, and the demand guard.", use: "Move the stagger slider to see the billed peak fall.", keys: ["energy", "electricity", "bill", "kwh", "demand", "peak", "leak"] },
  { path: "/signals", name: "Signal workbench", what: "Waveform, FFT, envelope spectrum, spectrogram, features and data quality.", use: "Switch the source (simulation, CWRU, phone, imported); press Stethoscope to listen.", keys: ["signals", "fft", "spectrum", "envelope", "listen", "stethoscope", "waveform"] },
  { path: "/diagnosis", name: "Diagnosis", what: "The ten-step pipeline, ranked hypotheses with evidence, alternatives, limits and the next check.", use: "Press Walk me through it for the guided explanation.", keys: ["diagnosis", "evidence", "hypothesis", "why", "walkthrough"] },
  { path: "/inspect", name: "Inspection bench", what: "CNC-04's parts and the ball-screw lab.", use: "Select a spectral peak to light up the component; try the backlash slider.", keys: ["inspect", "ball screw", "backlash", "parts"] },
  { path: "/validation", name: "Validation", what: "How accurate the engine is, on unseen runs and real CWRU bearing data.", use: "Press Run 30 tests to re-run it in the browser.", keys: ["validation", "accuracy", "trust", "test", "how accurate", "proof"] },
  { path: "/learn", name: "Learn", what: "Sensors explained, a glossary of every term, and interactive maths behind the decisions.", use: "Search a term or move the sliders in the maths labs.", keys: ["learn", "glossary", "meaning", "explain", "sensor", "formula", "math"] },
  { path: "/maintenance", name: "Repair decision", what: "Planned repair vs breakdown in rupees, with sensitivity, supplier quotes and the work order.", use: "Change the assumptions; send the decision to the owner on WhatsApp; the owner approves.", keys: ["repair", "maintenance", "decision", "cost", "rupees", "work order", "whatsapp"] },
  { path: "/owner", name: "Owner phone", what: "The owner's phone view, in Hindi or English, with the tag to approve.", use: "Sign in as owner, then tear the stub or press Approve.", keys: ["owner", "phone", "approve", "hindi", "mobile"] },
  { path: "/record", name: "Health record", what: "A consent-based machine record sealed with SHA-256 for lenders and buyers.", use: "Choose sections, issue the record, upload it to verify.", keys: ["record", "lender", "bank", "credit", "fingerprint", "verify"] },
  { path: "/carbon", name: "Carbon ledger", what: "CO₂e per part by operation, with an editable grid factor.", use: "Adjust the grid factor or solar share; export JSON or CSV.", keys: ["carbon", "co2", "emissions", "cbam", "scope 2"] },
  { path: "/growth", name: "Growth Lab", what: "Rooftop solar on real buildings with sun, shadow and yield.", use: "Pick a roof; see panels, yield and 25-year return.", keys: ["solar", "growth", "roof", "pv"] },
  { path: "/story", name: "Before and after", what: "One month with and without Karkhana, and a calculator for your own plant.", use: "Play the month; enter your shop's numbers; share the result card.", keys: ["story", "before after", "roi", "my plant", "my shop", "value"] },
  { path: "/onboard", name: "Add a machine", what: "A six-step wizard that reads the nameplate by OCR.", use: "Photograph the nameplate and confirm each field.", keys: ["onboard", "add machine", "nameplate", "new machine"] },
  { path: "/data", name: "Import data", what: "Bring your own CSV or JSON vibration data, validated in the browser.", use: "Map the columns, check quality, send to Signals.", keys: ["import", "csv", "upload", "data"] },
  { path: "/signin", name: "Sign in", what: "Choose a role: owner, supervisor or mistri.", use: "Demo PINs: owner 2036, supervisor 1111, mistri 2222.", keys: ["sign in", "login", "role", "pin", "owner", "supervisor", "mistri"] },
];

export function findPages(text: string) {
  const t = text.toLowerCase();
  return PAGES.filter((p) => p.keys.some((k) => t.includes(k)));
}
