# Project rationale and collision check

Research date: **2026-07-28**.

The goal was not “make another developer dashboard.” Candidate problems were sampled across home life, food waste, emergency planning, education, events, and community operations, then checked against the existing local portfolio and public competitors.

## Rejected directions

### General home inventory

[Homebox](https://github.com/sysadminsmedia/homebox) is an active, mature home inventory system with a large community. New commercial products also focus on insurance-ready photo and receipt vaults. A small new repository would either duplicate inventory CRUD or require high-trust mobile capture and legal claims beyond a credible v0.1.0.

### Pantry and expiry tracking

Recent product launches repeatedly combine pantry stock, receipt capture, expiry alerts, shopping lists, and meal suggestions. The recurring user complaint is data-entry friction, which a trustworthy solution cannot solve with a thin CLI or static interface. This space was excluded as crowded and mobile/vision dependent.

### Family emergency-plan generator

Offline access and printable plans are meaningful, but current products already personalize checklists and emergency binders. Safety content also requires jurisdiction-specific, continuously reviewed sources. A rushed cross-country rules database would be unsafe.

## Selected gap

People repeatedly need to:

- separate or join specific participants;
- respect capacity and accessibility assignments;
- balance numeric experience or ability;
- distribute categorical attributes;
- avoid repeat pairings over several sessions;
- understand why a set of rules is impossible.

Commercial tools address narrow slices such as weddings or classrooms:

- [Seatbee](https://www.seatbee.app/) focuses on event seating;
- [School Seating Optimizer](https://www.teacherassist.org/) focuses on classroom tables;
- [Shufflr](https://shufflr.me/) focuses on mobile group generation.

Existing open-source work is also domain-specific or requires an optimization stack:

- [GroupEng](https://groupeng.org/) targets education-research grouping rules;
- [Microsoft Workspace Collaboration Optimizer](https://github.com/microsoft/workspace-optimizer) is a notebook workflow for office planning;
- many GitHub “wedding seating” repositories are single algorithms or one-off applications.

The reusable gap is the layer underneath those interfaces: **plain-data assignment, hard/soft separation, deterministic evidence, repeat history, and actionable infeasibility explanations**.

## Why RosterFair is not a clone

RosterFair deliberately ships:

- no wedding-specific or school-specific data model;
- no account, backend, analytics, or drag-only workflow;
- a CLI and library usable in automation;
- four unrelated example domains;
- exact verification of returned hard constraints;
- a separate search-limit state;
- structural diagnostics and an irreducible hard-rule set;
- portable JSON, CSV, and offline HTML evidence.

The project can earn attention from both non-developers with a concrete assignment problem and developers building a domain-specific planner without forcing either audience into a hosted service.
