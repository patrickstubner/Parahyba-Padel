# Archived Prototype Reference (v0.9.12)

This directory archives the validated design and clickable prototype artifacts from the Canvas ideation phase (**v0.9.12**, 2026-12-25).

## Live Canvas Pages

- **Clickable Prototype (v0.9.12):** https://cursor.com/canvas/store-894cd74a-3bdf-4577-bfce-11ab7c1f6cc0/5b631ddf-4078-403c-af2f-d8ef76cb6e35
- **Concept & Architecture Notes (v0.9.12):** https://cursor.com/canvas/store-894cd74a-3bdf-4577-bfce-11ab7c1f6cc0/9dacab3b-4d6e-48ac-8522-c53f4c989809

## Contents

- `proto-v0.9.12.tsx` — Clickable prototype source (DE/PT-BR UI & simulated flows, including one-time invite links, QR codes, TV mode, player filter, and System Status).
- `concept-v0.9.12.tsx` — Original concept document (DE) covering roles, D1 schema, Americano/Mexicano rules, offline sync, and rollout plan.
- `screenshots/` — Mobile verification screenshots from `v0.9.12` (`shot_0912_card_mobile.png`, `shot_0912_confirm_mobile.png`).
- `icon-variants/` — Candidate 512px emblem/full and maskable icon exports for final selection.

## Usage Rules

- **Read-only historical reference:** Do not edit these archived snapshots, and do not import them from `src/` or `tests/`.
- **Excluded from tooling:** `prototype/` is excluded from `tsconfig.json`, `eslint.config.mjs`, and production Rsbuild bundles.
- **Language note:** These archived files remain in their original German/Portuguese form from the Canvas phase; all new production code, docs, and issues in this repository are written in English.

- **Secret-scan note:** The synthetic high-entropy demo string on line 1916 of `proto-v0.9.12.tsx` was replaced with `DEMO_INVITE_TOKEN_01` in this archived copy so `gitleaks` passes cleanly without ignore rules.
