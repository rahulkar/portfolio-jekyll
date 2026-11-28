---
title: Risk-first solution architecture
date: 2026-11-04
description: "Why a proof of concept should test the ugliest integration first, and how a go / no-go gate saves months of delivery."
icon: workflow
art: poc-gate
topics: [Architecture, Delivery]
image:
  path: /assets/og/notes/risk-first-solution-architecture-v1.png
  width: 1200
  height: 630
  alt: "Risk-first solution architecture, a note by Rahul Kar, with a line drawing of risks narrowing into a go/no-go gate"
---
Architecture diagrams look neat when every box is connected with straight arrows. In real enterprise delivery, projects rarely fail on the boxes you already know how to build—they stall on one legacy integration, a throughput assumption, or a security constraint nobody tested early.

## Start with what can break the plan

In the [Discover](/how-i-work/#discover) phase, the goal is not to design the final platform on day one. It is to inventory existing systems, map constraints, and build a short list of the things most likely to invalidate the plan:

- An undocumented third-party API or rate limit.
- Latency, cost, or accuracy thresholds on an LLM or retrieval pipeline.
- Data residency, authentication, or compliance rules that block a managed service.

## What a proof of concept actually buys

A [proof of concept](/how-i-work/#prototype) is an experiment, not the first sprint of production code. Exercise only the risky shortlist with running code, measure real latency and failure modes, and use those numbers to ground the effort and cost estimate.

If the numbers do not hold up, a clean **no-go** (or scope pivot) after two weeks is a win—not a failure.

## Handing over to architecture and scale

Once the risky parts are proven, the [Architect](/how-i-work/#architect) and [Scale](/how-i-work/#scale) stages become straightforward engineering:

- System context and data-flow diagrams reflect measured behaviour rather than assumptions.
- The release roadmap sequences value cleanly from pilot to production.
- CI/CD pipelines, automated tests, and runbooks are built around real failure modes discovered during the prototype.
