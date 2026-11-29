# Sample files for testing the prototype

Use these to try the **Import data** and **Visual inspection** screens without your own data. Both screens can load them with one click, and you can also download them from this folder and upload them by hand.

## `data/`: for Import data (`/data`)

| File | What it is | Source | What to expect |
|---|---|---|---|
| `cwru-outer-race-fault-1s.csv` | 1 s of drive-end vibration from a bearing with an outer-race defect, 12 kHz, 1,797 rpm | **Real measurement**, CWRU Bearing Data Center (file 130) | Quality *good*. In Signals, a clear envelope line at BPFO ≈ 107 Hz and its harmonics |
| `cwru-healthy-bearing-1s.csv` | The same rig and speed with a healthy bearing | **Real measurement**, CWRU (file 97) | Quality *good*. No BPFO line; compare with the fault |
| `cnc04-triaxial-current-temp.csv` | Vibration X and Y, motor current, bearing temperature and rpm at 12.8 kHz | Simulated by `scripts/make-sample.ts` | Three blank cells and one duplicate row are flagged on purpose |
| `messy-logger-export.csv` | A logger export in m/s² with millisecond timestamps | Derived from the CWRU healthy file | The checks report a 60-sample gap, a duplicate row, blank current cells, clipping at ±16 g and the unit conversion |
| `vmc-spindle-window.json` | A JSON export (`{"data": [...]}`) with acceleration, spindle current, temperature and rpm per sample | CWRU fault, plus generated current and temperature | Shows the JSON path and multi-channel mapping |

Regenerate with `python -I scripts/make-import-samples.py`.

## `inspection/`: for Visual inspection (`/vision`)

Computer-rendered images of a turned steel flange, taken from a fixed top-down camera with the same lighting, as at a fixtured inspection station. **They are not photographs.** `golden-reference.png` is the good part that every sample is compared against.

| File | Defect | Trained model | Golden reference |
|---|---|---|---|
| `part-0411-good.png` | none (sensor noise only) | pass | pass |
| `part-0412-scratch.png` | handling scratch | reject | review |
| `part-0413-pitting.png` | cluster of pits | reject | review |
| `part-0414-burr.png` | burr on a bolt-hole edge | reject | review |
| `part-0415-crack.png` | hairline crack from the bore | reject | review |
| `part-0416-rust.png` | corrosion stain | review | reject |
| `part-0417-chatter.png` | chatter marks from tool vibration | reject | reject |

These are the verdicts each method returns (checked with **Inspect all 7**).
- **Trained model** (the default): a PaDiM-style anomaly model trained in the browser on the 16 good parts in `train/`, which include small shifts, rotations and lighting changes. It catches thin defects such as scratches and cracks that a plain difference smooths away. A broad, faint stain only reaches *review*.
- **Golden reference**: a smoothed pixel difference against `golden-reference.png`, kept for comparison.

`manifest.json` lists the same information in machine-readable form. Regenerate with `python -I scripts/make-inspection-samples.py`.
