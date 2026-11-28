---
title: Designing reliable AI agent loops
date: 2026-11-18
description: "Why production AI agents fail in unbounded loops, and how to bound state, tool calls, verification, and human gates."
icon: bot
art: agent-loop
topics: [Agentic AI, Architecture]
image:
  path: /assets/og/notes/designing-reliable-ai-agent-loops-v1.png
  width: 1200
  height: 630
  alt: "Designing reliable AI agent loops, a note by Rahul Kar, with a line drawing of a bounded state-machine loop"
---
An AI agent is not magic; it is a `while` loop that hands state to a model, runs the tool the model asked for, and feeds the result back in. Most demos look great on the happy path and fall apart the moment a tool times out, returns partial data, or sends the model around in circles.

## The loop is a state machine

Treat an agent loop the same way you treat any distributed workflow: give every turn explicit state, a strict step budget, and clear exit conditions.

- **Hard step and token budgets**: cap iterations (for example 8–12 tool turns) and wall-clock time so a confused prompt cannot spin forever.
- **Typed tool contracts**: validate inputs and outputs with a schema before a tool runs and before its response goes back into context.
- **Idempotent side effects**: reads can retry freely; writes, tickets, and deployments need idempotency keys or a dry-run mode.

## Bounded tools and verification

Models recover remarkably well when a tool returns a clear, structured error instead of a stack trace or an empty failure. The bigger win is separating generation from verification:

- Run deterministic checks (schema validation, policy rules, linters, or unit tests) inside the loop so the model fixes concrete errors rather than guessing.
- Keep context compact between steps by summarising large tool payloads rather than appending raw logs on every iteration.
- Route irreversible actions through a human approval gate—the same [go / no-go discipline](/how-i-work/#prototype) used in hardware and enterprise delivery.

## Where Google ADK and CI/CD meet

When building agentic systems with frameworks like Google ADK, the hardest problems look familiar to anyone from test automation and DevOps:

- **Evaluation suites behave like regression suites**: pin golden trajectories and failure cases in CI before changing prompts or tools.
- **Observability is non-negotiable**: log every model turn, tool latency, token count, and exit reason so you can replay a bad run step by step.
- **Graceful fallback**: if the loop hits its budget without converging, return a partial structured report and hand off cleanly instead of timing out silently.
