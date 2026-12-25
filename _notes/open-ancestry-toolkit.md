---
title: Building and analysing open-ancestry-toolkit
date: 2026-12-25
description: "Inside ancestrykit: zero-dependency streaming I/O, EM admixture, a Viterbi fix for messy mtDNA coordinates, an offline atlas, and the one-line bug that broke CI #1."
icon: dna
art: ancestry-tree
topics: [Genomics, Architecture]
image:
  path: /assets/og/notes/open-ancestry-toolkit-v1.png
  width: 1200
  height: 630
  alt: "Building and analysing open-ancestry-toolkit, a note by Rahul Kar, with a line drawing of a banded chromosome beside a branching haplogroup tree"
---
Consumer DNA exports are awkward files. They range from compact microarray text dumps to multi-gigabyte exome exports, every vendor formats columns a little differently, and the default instinct is still to upload the whole file to somebody else's server.

[open-ancestry-toolkit](https://github.com/rahulkar/open-ancestry-toolkit) (`ancestrykit` v0.1.0) started from a simpler question: how far can pure Python standard library go when keeping raw genotypes on your own machine is a hard constraint?

The repository is public as of its initial commit (`98bd558`, `v1 init` on 25 December 2026). Looking back over it as both builder and code reviewer turns up a handful of genuinely neat engineering tricks—and one very ordinary TOML mistake that broke CI on the very first push.

## Zero dependencies as a design budget

The core package requires Python 3.11+ and no mandatory third-party libraries. Optional extras add NumPy/SciPy (`[science]`) to speed up optimisation and `requests` (`[fetch]`) to download public open-access reference panels, but streaming conversion, admixture MLE, local-ancestry scanning, Y-DNA/mtDNA calling, and offline HTML report generation all run on stdlib alone.

Keeping the footprint small forces disciplined data flow in `src/ancestrykit/io/`:

- **One-pass streaming**: `iter_genotypes` in `readers.py` reads 1 MB text buffers (`.gz` included) in `O(1)` RAM and auto-detects CircleDNA, 23andMe, AncestryDNA, comma- or semicolon-delimited FTDNA/MyHeritage CSV, and single- or multi-sample VCF.
- **Pipeline fan-out**: `run-all` reads the raw file once and feeds `QCAccumulator`, the primary `PanelMatcher`, optional HapMap3 control matchers, non-PAR chrY calls, and mtDNA marker observations in the same pass.
- **Chromosome bucketing**: `convert_to_23andme(..., sort_chroms=True)` in `writers.py` avoids an in-memory sort by opening 25 per-chromosome temp files under `tempfile.mkdtemp(prefix="ancestrykit_sort_")`, streaming lines into each bucket, and concatenating them with `shutil.copyfileobj`.

One subtle tradeoff sits in that writer: bucketing orders output by chromosome (`1`–`22`, `X`, `Y`, `MT`), not by genomic position within each chromosome. That is plenty for downstream matchers that key on `(chrom, pos)` or `rsid`, and keeps RAM flat on huge exome exports, though it is worth naming honestly rather than calling it a full positional sort.

## Where admixture maths gets sneaky

Most ancestry scripts fail quietly in the edges of numerical optimisation rather than in the textbook formula. The choices inside `core/admixture.py` and `core/local_ancestry.py` are meant to surface uncertainty instead of hiding it behind one confident percentage:

- **Dual solver**: when `[science]` is installed, `fit_admixture_mle` uses SciPy `SLSQP` with an exact analytic gradient (`ftol=1e-12`, `maxiter=400`); otherwise it falls back to pure-stdlib EM (`max_iter=1500`, `tol=1e-6`).
- **Escaping the EM zero trap**: multiplicative EM cannot revive a component whose starting weight is `0.0`. Before resampling bootstrap replicates, the stdlib path builds a floored warm start so zero-weighted components can re-enter the fit if a resample supports them:

```python
warm = [max(w, 0.01) for w in weights]
warm_sum = sum(warm)
warm = [w / warm_sum for w in warm]
```

- **MLE kept separate from softmax**: Hardy–Weinberg mixture proportions answer a different question from single-population classification. `softmax_classification` stays explicitly separated and clamps log-likelihood differences at `-700.0` before calling `math.exp` so extreme likelihood gaps never underflow.
- **Self-checks beside the headline**: largest-remainder rounding guarantees percentages sum to exactly `100.00%`, reported next to 95% bootstrap CIs, odd/even autosome split consistency, a 250 kb LD-pruned sensitivity check, and HWE heterozygosity calibration (`F_IS` proxy).
- **Honest p-values in local ancestry**: `run_local_ancestry_scan` picks the top two estimated components (or `--pop-a` / `--pop-b`), runs a 500 kb LD-pruned Monte Carlo uniformity test, and computes a Phipson–Smyth p-value `(k + 1) / (n + 1)` so finite simulations never claim an impossible `0.0`. If excluded ancestries add up to `5.0%` or more, it emits `multi_component_warning` rather than letting a three-way genome masquerade as recent two-way block clustering.

## Untangling messy real-world coordinates

The most interesting code in the repo has nothing to do with statistical glam; it deals with quirks baked into real exports.

On the paternal side, `core/ydna.py` restricts chrY reads to non-PAR coordinates, walks the YFull v10 tree root-to-tip via DFS with score `new_der - 0.65 * new_anc`, checks competing major clades (`A`–`T`), and corroborates against ISOGG. When fewer than `50` non-PAR chrY sites are present (typical of XX samples or autosomal-only chips), it returns `status: "insufficient_coverage"` cleanly instead of guessing a clade.

On the maternal side, legacy hg19 exports occasionally annotate mitochondrial rows using Yoruba (`16,571 bp`) instead of rCRS (`16,569 bp`)—and a CircleDNA export can even mix the two. Rather than hardcoding a single vendor patch, `_infer_coordinate_map` in `core/mtdna.py` runs a 7-state Viterbi dynamic program over `offsets = (-3, -2, -1, 0, 1, 2, 3)` (match `+1.0`, mismatch `-1.5`, offset-switch penalty `-6.0`) to align reported reference bases back onto rCRS before collapsing duplicate mutations within `2 bp`.

From there, `call_mtdna_haplogroup` detects the classic COII/tRNA-Lys 9-bp deletion in two ways: either an explicit indel allele near `8265..8295`, or an empty 9-bp gap (`8271..8279` or `8281..8289`) flanked by at least `14` called bases in `8261..8270` and `8291..8300`. Every haplogroup across PhyloTree 17.3 (5,435 clades) is then scored with HaploGrep's weighted Kulczynski formula:

```python
score = 0.5 * (mw / hw) + 0.5 * (mw / sw)
```

## One HTML file, zero network

Privacy is easiest to keep when the output file cannot phone home even by accident. `report/dashboard.py` inlines CSS, `app.js` (62.5 KB), and a 54 KB Natural Earth 110m vector atlas (`world_atlas.json`) into a single self-contained HTML report with a strict meta Content-Security-Policy:

```html
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'" />
```

Inline JSON escapes `</`, `\u2028`, and `\u2029`; `app.js` HTML-escapes dynamic strings; `localStorage` calls sit inside `try/catch` for `file://` private-browsing contexts; tabs follow WAI-ARIA roving tabindex rules; and migration arcs split cleanly across the antimeridian. Both `Archive Dark` and `Atlas Light` themes work offline, and `prefers-reduced-motion` is respected.

The one optional network feature—`--fetch-subpops`—sends at most 300 LD-pruned, high-`F_ST` public rsIDs (never your genotypes) to the Ensembl REST API in batches of 100 and caches the allele frequencies in `ensembl_cache.json`.

## What a close read turns up

Reading a `v1 init` commit with fresh reviewer eyes immediately pays for itself. Here are the concrete gaps and the bug that sank the first CI run:

```toml
[project.urls]
Homepage = "https://github.com/ancestrykit/ancestrykit"
Issues = "https://github.com/ancestrykit/ancestrykit/issues"
dependencies = []
```

`dependencies = []` slipped directly underneath `[project.urls]` instead of `[project]` in `pyproject.toml`. PEP 621 requires every key under `[project.urls]` to be a string URL, so all three GitHub Actions jobs (`quality` on Python 3.11–3.14, `core-zero-deps`, and `build-wheel`) failed in 27 seconds—alongside placeholder `ancestrykit/ancestrykit` URLs that still need updating to `rahulkar/open-ancestry-toolkit`.

| Area | Current design | Gap to close |
| --- | --- | --- |
| Packaging | Zero-dep core | `dependencies` under `[project.urls]` |
| References | Post-fetch SHA-256 | Unpinned on first download |
| Genome build | GRCh37/hg19 panels | No hg38 liftover yet |
| `F_ST` stats | Equal-weighted `G_ST` | No sample-size correction |
| Cohorts | 1000G, HapMap3, Omni | No MENA, CAS, OCE, Khoisan |

Reading those side by side makes the cleanup list short: move `dependencies = []` back under `[project]` and update the placeholder URLs; pin expected SHA-256 hashes in `REFERENCE_URLS` so downloads are not trust-on-first-use; and keep being explicit about hg19 coordinates, equal-weighted Nei's `G_ST` (without cohort `N_k`), and missing reference cohorts (MENA, Central Asia, Oceania, Island SEA, Siberia/Arctic, Caucasus/Eastern Europe, and Khoisan/Horn Africa) unless a custom CSV/TSV panel is supplied.

## What building it reinforces

Working on personal genomics echoes the same habits as [building reliable AI agent loops](/notes/designing-reliable-ai-agent-loops/) and [risk-first architecture](/notes/risk-first-solution-architecture/). Put the hard constraint up front (here, local-first and zero mandatory dependencies). Let deterministic checks catch silent failure modes like coordinate shifts, zero-trapped EM weights, and mixed genome builds. And verify everything against synthetic fixtures (`examples/generate_synthetic_data.py` covers 11 profiles plus `--clustered`) so no real DNA ever touches the repo, CI, or a test suite.
