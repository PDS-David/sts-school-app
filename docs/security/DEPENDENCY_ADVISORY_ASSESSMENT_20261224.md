# Dependency advisory remediation — 24 December 2026

## Changes proposed in this branch

- Backend Mammoth is updated from `^1.12.2` to `^1.12.3`; the regenerated lockfile must resolve the patched release.
- The root workspace overrides the inherited mobile DOM-parser chain to `css-select@5.2.2` and `domutils@4.1.2`.
- A fail-closed postinstall compatibility shim adds the `domhandler.isTag` predicate to css-select's CommonJS and ESM default adapters. This preserves css-select 5's adapter contract while retaining the domutils 4 security fixes.
- Regression tests cover normal SVG selector matching, `isTag` adapter use, deep-tree traversal and duplicate-context removal, in addition to the Mammoth/Multer/SheetJS/Nodemailer/Zod dependency smoke tests.

## Why the compatibility shim is required

A previous override trial using css-select 5.2.2 with domutils 4.1.2 failed because domutils 4 no longer re-exports `isTag`, which css-select 5 expects on its default adapter. The previous trial was correctly rejected. This branch does not repeat the override alone: it adds the missing predicate from css-select's own `domhandler` dependency, constructs an explicit adapter object, and tests both module entry points.

The patch script verifies exact package versions and expected source markers. It fails installation rather than silently applying to an unexpected package layout. No advisory is allowlisted or suppressed.

## Merge gate

This is a proposed compatibility backport, not a declared fix until:
1. lockfile regeneration succeeds;
2. the normal high-severity dependency audit passes with no exception;
3. the adapter and deep-tree regression tests pass;
4. backend/mobile typechecks, bundle export and the full CI suite pass.

No production migration, deployment, or curriculum activation is included.
