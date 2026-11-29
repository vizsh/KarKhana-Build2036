"use client";

import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { UploadSimple } from "@phosphor-icons/react";
import { SIZE, compareToReference, drawFlange, localAnomaly, type Defect, type InspectionResult } from "@/lib/vision";
import { score as modelScore, train as trainModel, type AnomalyModel } from "@/lib/vision-model";
import { Keys, PanelHead } from "@/components/ui/controls";
import { ProvenanceMark } from "@/components/world/Marks";

type Sample = { id: string; label: string; defect: Defect };
const SAMPLES: Sample[] = [
  { id: "ok", label: "Part 0411", defect: "none" },
  { id: "scratch", label: "Part 0412", defect: "scratch" },
  { id: "pit", label: "Part 0413", defect: "pit" },
  { id: "burr", label: "Part 0414", defect: "burr" },
];

const REPO = "/samples/inspection";
const REPO_PARTS = [
  { file: "part-0411-good.png", label: "Part 0411", note: "good part" },
  { file: "part-0412-scratch.png", label: "Part 0412", note: "scratch" },
  { file: "part-0413-pitting.png", label: "Part 0413", note: "pitting" },
  { file: "part-0414-burr.png", label: "Part 0414", note: "burr" },
  { file: "part-0415-crack.png", label: "Part 0415", note: "crack" },
  { file: "part-0416-rust.png", label: "Part 0416", note: "corrosion" },
  { file: "part-0417-chatter.png", label: "Part 0417", note: "chatter marks" },
];

/** Load an image URL into ImageData at the inspection size. */
function loadImageData(src: string) {
  return new Promise<{ data: ImageData; url: string }>((resolve, reject) => {
    const im = new Image();
    im.onload = () => {
      const c = document.createElement("canvas");
      c.width = c.height = SIZE;
      const g = c.getContext("2d")!;
      const s = Math.max(SIZE / im.width, SIZE / im.height);
      g.drawImage(im, (SIZE - im.width * s) / 2, (SIZE - im.height * s) / 2, im.width * s, im.height * s);
      resolve({ data: g.getImageData(0, 0, SIZE, SIZE), url: c.toDataURL() });
    };
    im.onerror = reject;
    im.src = src;
  });
}

type HistoryRow = { at: number; name: string; category: string; verdict: string; score: number; method: string };

function imageDataFromDraw(defect: Defect, seed: number) {
  const c = document.createElement("canvas");
  c.width = c.height = SIZE;
  const g = c.getContext("2d")!;
  drawFlange(g, defect, seed);
  return { data: g.getImageData(0, 0, SIZE, SIZE), url: c.toDataURL() };
}

export function VisionWorkspace() {
  const [category, setCategory] = useState<"repo" | "flange" | "upload">("repo");
  const [repoFile, setRepoFile] = useState(REPO_PARTS[1].file);
  const [batch, setBatch] = useState(false);
  const [method, setMethod] = useState<"model" | "reference">("model");
  const [model, setModel] = useState<AnomalyModel | null>(null);
  const [training, setTraining] = useState(false);
  const modelRef = useRef<AnomalyModel | null>(null);

  /** Train the anomaly model on the repository's 16 good parts (once per page load). */
  const ensureModel = async () => {
    if (modelRef.current) return modelRef.current;
    setTraining(true);
    const imgs = await Promise.all(Array.from({ length: 16 }, (_, k) => loadImageData(`${REPO}/train/good-${String(k + 1).padStart(2, "0")}.png`)));
    const m = trainModel(imgs.map((x) => x.data));
    modelRef.current = m;
    setModel(m);
    setTraining(false);
    return m;
  };
  const [sampleId, setSampleId] = useState("scratch");
  const [upload, setUpload] = useState<{ name: string; data: ImageData; url: string } | null>(null);
  const [result, setResult] = useState<InspectionResult | null>(null);
  const [current, setCurrent] = useState<{ url: string; name: string } | null>(null);
  const [overlay, setOverlay] = useState(true);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const heat = useRef<HTMLCanvasElement>(null);

  const inspectRepo = async (file: string) => {
    const part = REPO_PARTS.find((x) => x.file === file)!;
    const test = await loadImageData(`${REPO}/${file}`);
    let r: InspectionResult;
    if (method === "model") {
      r = modelScore(await ensureModel(), test.data);
    } else {
      const ref = await loadImageData(`${REPO}/golden-reference.png`);
      r = compareToReference(test.data, ref.data);
    }
    setResult(r);
    setCurrent({ url: test.url, name: `${part.label} (${file})` });
    setHistory((h) => [{ at: Date.now(), name: part.label, category: `Repo sample: ${part.note}`, verdict: r.verdict, score: r.score, method }, ...h].slice(0, 12));
  };

  const inspectAll = async () => {
    setBatch(true);
    for (const p of REPO_PARTS) {
      setRepoFile(p.file);
      await inspectRepo(p.file);
      await new Promise((r) => setTimeout(r, 350));
    }
    setBatch(false);
  };

  const inspect = () => {
    if (category === "repo") {
      void inspectRepo(repoFile);
    } else if (category === "flange") {
      const s = SAMPLES.find((x) => x.id === sampleId)!;
      const test = imageDataFromDraw(s.defect, 3);
      const ref = imageDataFromDraw("none", 3);
      const r = compareToReference(test.data, ref.data);
      setResult(r);
      setCurrent({ url: test.url, name: s.label });
      setHistory((h) => [{ at: Date.now(), name: s.label, category: "Turned flange (synthetic)", verdict: r.verdict, score: r.score, method: "reference" }, ...h].slice(0, 12));
    } else if (upload) {
      const r = localAnomaly(upload.data);
      setResult(r);
      setCurrent({ url: upload.url, name: upload.name });
      setHistory((h) => [{ at: Date.now(), name: upload.name, category: "Uploaded image", verdict: r.verdict, score: r.score, method: "local" }, ...h].slice(0, 12));
    }
  };

  useEffect(() => {
    const c = heat.current;
    if (!c || !result) return;
    const g = c.getContext("2d")!;
    const img = g.createImageData(SIZE, SIZE);
    for (let i = 0; i < result.map.length; i++) {
      const v = result.map[i];
      const a = Math.max(0, (v - result.threshold * 0.5) / (1 - result.threshold * 0.5));
      img.data[i * 4] = 219;
      img.data[i * 4 + 1] = 141 - 60 * a;
      img.data[i * 4 + 2] = 105 - 50 * a;
      img.data[i * 4 + 3] = Math.min(220, a * 320);
    }
    g.putImageData(img, 0, 0);
  }, [result]);

  const onFile = (f: File) => {
    const url = URL.createObjectURL(f);
    const im = new Image();
    im.onload = () => {
      const c = document.createElement("canvas");
      c.width = c.height = SIZE;
      const g = c.getContext("2d")!;
      const s = Math.max(SIZE / im.width, SIZE / im.height);
      g.drawImage(im, (SIZE - im.width * s) / 2, (SIZE - im.height * s) / 2, im.width * s, im.height * s);
      setUpload({ name: f.name, data: g.getImageData(0, 0, SIZE, SIZE), url: c.toDataURL() });
      setResult(null);
      setCurrent({ url: c.toDataURL(), name: f.name });
    };
    im.src = url;
  };

  return (
    <div className="mx-auto w-full max-w-[1400px] px-4 py-6 md:px-8">
      <header className="max-w-[80ch]">
        <h1 className="font-headline text-[34px] font-semibold leading-[1.02] tracking-[-0.03em] text-fg md:text-[42px]">Visual inspection</h1>
        <p className="mt-2 text-[14.5px] leading-relaxed text-fg-dim">
          A screening step at the end of the line. An anomaly model is trained in your browser on 16 good parts, learns what normal looks like patch by patch, and flags anything statistically unlikely. It needs no examples of defects. It shows where a part differs, and a person decides.
        </p>
      </header>

      <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex flex-col gap-6">
          <div className="flex flex-wrap items-center gap-3">
            <Keys label="Category" size="sm" value={category} onChange={(c) => { setCategory(c); setResult(null); setCurrent(null); }} options={[{ value: "repo", label: "Sample parts" }, { value: "flange", label: "Drawn flange" }, { value: "upload", label: "Your image" }]} />
            {category === "repo" ? (
              <button type="button" onClick={() => void inspectAll()} disabled={batch} className="inline-flex h-8 items-center gap-1.5 rounded-[2px] border border-[var(--rule)] px-3 font-display text-[12.5px] font-semibold uppercase tracking-[0.06em] text-fg hover:bg-graphite-3 disabled:opacity-50">
                {batch ? "Inspecting the batch…" : "Inspect all 7"}
              </button>
            ) : null}
            {category === "repo" ? (
              <Keys label="Method" size="sm" value={method} onChange={(v) => { setMethod(v); setResult(null); }} options={[{ value: "model", label: "Trained model" }, { value: "reference", label: "Golden reference" }]} />
            ) : category === "flange" ? (
              <Keys label="Sample part" size="sm" value={sampleId} onChange={(v) => { setSampleId(v); setResult(null); setCurrent(null); }} options={SAMPLES.map((s) => ({ value: s.id, label: s.label }))} />
            ) : (
              <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[2px] border border-[var(--rule)] px-3 font-display text-[12.5px] font-semibold uppercase tracking-[0.06em] text-fg hover:bg-graphite-3">
                <UploadSimple size={14} /> Choose image
                <input type="file" accept="image/*" className="sr-only" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
              </label>
            )}
            <button type="button" onClick={inspect} disabled={category === "upload" && !upload} className="mat-aluminium engraved h-9 rounded-[2px] px-4 font-display text-[13.5px] font-semibold uppercase tracking-[0.08em] disabled:opacity-40">
              Inspect
            </button>
          </div>

          {category === "repo" && (
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
              {REPO_PARTS.map((p) => (
                <button key={p.file} type="button" onClick={() => { setRepoFile(p.file); setResult(null); setCurrent(null); }} className={clsx("group flex flex-col items-center gap-1 border p-1 transition-colors", repoFile === p.file ? "border-signal" : "border-[var(--rule)] hover:bg-graphite-2")}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`${REPO}/${p.file}`} alt={`${p.label}, ${p.note}`} className="aspect-square w-full" />
                  <span className="font-mono text-[10px] text-fg-dim">{p.label}</span>
                </button>
              ))}
            </div>
          )}
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <figure>
              <figcaption className="mb-1.5 flex items-center justify-between font-mono text-[10.5px] text-fg-dim">
                <span>{current?.name ?? (category === "upload" ? "No image yet" : "Select Inspect to image the part")}</span>
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" checked={overlay} onChange={(e) => setOverlay(e.target.checked)} className="accent-[var(--signal)]" /> heatmap
                </label>
              </figcaption>
              <div className="relative aspect-square w-full max-w-[420px] overflow-hidden bg-[#1b1f20]">
                {current && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={current.url} alt={`Inspection image of ${current.name}`} className="absolute inset-0 h-full w-full" />
                )}
                <canvas ref={heat} width={SIZE} height={SIZE} className={clsx("absolute inset-0 h-full w-full mix-blend-screen transition-opacity", overlay && result ? "opacity-100" : "opacity-0")} aria-hidden />
                {result?.box && (
                  <div
                    className="absolute border-2 border-[var(--signal)]"
                    style={{ left: `${(result.box[0] / SIZE) * 100 - 2}%`, top: `${(result.box[1] / SIZE) * 100 - 2}%`, width: `${((result.box[2] - result.box[0]) / SIZE) * 100 + 4}%`, height: `${((result.box[3] - result.box[1]) / SIZE) * 100 + 4}%` }}
                    aria-label="Suspected defect region"
                  />
                )}
              </div>
            </figure>
            <div className="flex flex-col gap-4">
              {category === "flange" && (
                <figure>
                  <figcaption className="mb-1.5 font-mono text-[10.5px] text-fg-dim">Golden reference</figcaption>
                  <RefImage />
                </figure>
              )}
              {category === "repo" && (
                <figure>
                  <figcaption className="mb-1.5 font-mono text-[10.5px] text-fg-dim">Golden reference (golden-reference.png)</figcaption>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`${REPO}/golden-reference.png`} alt="Golden reference flange" className="aspect-square w-full max-w-[220px]" />
                </figure>
              )}
              {result && (
                <div className={clsx("px-4 py-3", result.verdict === "pass" ? "instrument" : "mat-paper text-ink")}>
                  <div className="flex items-baseline justify-between">
                    <span className={clsx("font-display text-[22px] font-bold uppercase tracking-[0.04em]", result.verdict === "pass" ? "text-ok" : "")}>{result.verdict === "pass" ? "Pass" : result.verdict === "review" ? "Review" : "Reject"}</span>
                    <span className="font-mono text-[11px]">score {result.score.toFixed(3)}</span>
                  </div>
                  <p className={clsx("mt-1 text-[13px] leading-snug", result.verdict === "pass" ? "text-fg-dim" : "")}>
                    {result.box ? `Deviation over ${result.areaPct.toFixed(2)}% of the image, boxed. A person should confirm before scrapping.` : "No region exceeds the threshold."}
                  </p>
                  <p className={clsx("mt-1 font-mono text-[10px]", result.verdict === "pass" ? "text-fg-faint" : "text-ink-soft")}>
                    {result.method}. Threshold {result.threshold}.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        <aside className="flex flex-col gap-6">
          {category === "repo" && (
            <div className="border border-[var(--rule)] bg-graphite-2 px-4 py-3">
              <PanelHead aside={<ProvenanceMark kind="calculated" />}>Model card</PanelHead>
              <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[12.5px]">
                <dt className="text-fg-faint">Method</dt><dd className="text-fg">PaDiM-style patch distribution model (Defard et al., 2020)</dd>
                <dt className="text-fg-faint">Trained on</dt><dd className="text-fg">{model ? `${model.trainedOn} good parts, no defect examples` : training ? "training now…" : "16 good parts (trains on first inspection)"}</dd>
                <dt className="text-fg-faint">What it learns</dt><dd className="text-fg">a Gaussian per 4 × 4 px patch ({model ? (model.gw * model.gh).toLocaleString("en-IN") : "6,400"} patches) over 5 features: intensity, local mean, contrast, edges, curvature</dd>
                <dt className="text-fg-faint">Score</dt><dd className="text-fg">Mahalanobis distance of each patch from its learned normal</dd>
                <dt className="text-fg-faint">Alarm level</dt><dd className="text-fg">calibrated on the training set{model ? `; worst good patch scores ${model.trainMaxScore.toFixed(2)} of the alarm` : ""}</dd>
                <dt className="text-fg-faint">Training time</dt><dd className="text-fg">{model ? `${model.trainMs.toFixed(0)} ms, in this browser` : "–"}</dd>
                <dt className="text-fg-faint">Verdict</dt><dd className="text-fg">pass below the alarm; review above it; reject at 2.5 × the alarm or over 1.2 % of the part</dd>
              </dl>
              <p className="mt-2 text-[11.5px] leading-snug text-fg-faint">Training images: public/samples/inspection/train. Switch the method to Golden reference to compare with a plain pixel difference.</p>
            </div>
          )}
          <div>
            <PanelHead aside={<ProvenanceMark kind="calculated" />}>Method and limits</PanelHead>
            <ul className="mt-2 flex flex-col gap-1.5 text-[13px] leading-snug text-fg-dim">
              <li>Sample parts are computer-rendered images of a turned steel flange from a fixed camera (public/samples/inspection in the repository), not photographs. Defects are drawn on purpose; manifest.json lists the expected verdicts.</li>
              <li>With a golden reference, the result is a smoothed pixel difference. It needs fixed lighting and fixturing to work on real parts.</li>
              <li>For your own images there is no reference, so a local-contrast method flags scratches and pits but also reacts to texture and edges.</li>
              <li>The trained model uses hand-built patch features rather than a deep network&apos;s, so it runs in any browser with no download. A production line would swap in CNN features (PaDiM or PatchCore on a pretrained backbone) and retrain on its own good parts.</li>
            </ul>
          </div>
          <div className="border-t border-[var(--rule)] pt-4">
            <PanelHead>Inspection history</PanelHead>
            {history.length === 0 ? (
              <p className="mt-2 text-[13px] text-fg-faint">No inspections yet in this session.</p>
            ) : (
              <ol className="mt-2 flex flex-col">
                {history.map((h, i) => (
                  <li key={h.at + i} className="grid grid-cols-[1fr_auto] gap-2 border-t border-[var(--rule)] py-2 text-[13px]">
                    <span className="text-fg">
                      {h.name} <span className="text-fg-faint">({h.category})</span>
                    </span>
                    <span className={clsx("font-mono text-[11.5px] uppercase", h.verdict === "pass" ? "text-ok" : h.verdict === "review" ? "text-inspect" : "text-stop")}>{h.verdict}</span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

function RefImage() {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setUrl(imageDataFromDraw("none", 3).url);
  }, []);
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="Golden reference flange" className="aspect-square w-full max-w-[220px]" />
  ) : (
    <div className="aspect-square w-full max-w-[220px] bg-[#1b1f20]" />
  );
}
