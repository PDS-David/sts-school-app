#!/usr/bin/env node
'use strict';

const fs = require('node:fs');

const APPROVED_EXCEPTIONS = Object.freeze({
  high: Object.freeze({
    '@expo/cli': ['56.1.27'],
    expo: ['56.0.24'],
    'css-select': ['5.2.2'],
    domutils: ['3.2.2'],
    zod: ['3.25.76'],
  }),
  moderate: Object.freeze({
    '@expo/fingerprint': ['0.19.10'],
    'css-what': ['6.2.2'],
    glob: ['13.0.7'],
    minimatch: ['10.2.6'],
    'react-native-svg': ['15.15.5'],
  }),
  low: Object.freeze({}),
});

function evaluateAuditPolicy(report, lock) {
  const totals = report.metadata?.vulnerabilities ?? {};
  const observed = { low: 0, moderate: 0, high: 0, critical: 0 };
  const violations = [];
  const reviewedExceptions = [];

  for (const [name, finding] of Object.entries(report.vulnerabilities ?? {})) {
    const severity = finding.severity;
    if (!Object.hasOwn(observed, severity)) {
      violations.push(`Unsupported severity for ${name}: ${severity}`);
      continue;
    }
    observed[severity] += 1;

    const nodes = (finding.nodes ?? []).map((path) => ({
      path,
      version: lock.packages?.[path]?.version ?? 'unknown',
    }));
    const advisories = (finding.via ?? []).map((entry) => typeof entry === 'string'
      ? { dependency: entry }
      : {
          title: entry.title,
          source: entry.source,
          url: entry.url,
          range: entry.range,
          fixAvailable: entry.fixAvailable,
        });
    console.log(`AUDIT DETAIL ${name} (${severity}): ${JSON.stringify({ nodes, advisories, fixAvailable: finding.fixAvailable })}`);
    if (severity === 'critical') {
      violations.push(`CRITICAL ${name}: ${JSON.stringify(nodes)}`);
      continue;
    }

    const allowedVersions = APPROVED_EXCEPTIONS[severity]?.[name];
    const approved = Array.isArray(allowedVersions)
      && nodes.length > 0
      && nodes.every((node) => allowedVersions.includes(node.version));

    const rendered = `${severity.toUpperCase()} ${name}: ${JSON.stringify(nodes)}`;
    if (approved) {
      reviewedExceptions.push(rendered);
    } else {
      violations.push(`${rendered} — no matching exact-version exception`);
    }
  }

  for (const severity of Object.keys(observed)) {
    if (Number(totals[severity] ?? 0) !== observed[severity]) {
      violations.push(
        `Audit report count mismatch for ${severity}: metadata=${totals[severity] ?? 0}, entries=${observed[severity]}`,
      );
    }
  }

  return { totals, observed, reviewedExceptions, violations };
}

function main() {
  const reportPath = process.argv[2];
  const lockPath = process.argv[3] ?? 'package-lock.json';
  if (!reportPath) {
    console.error('Usage: node scripts/security/check-dependency-audit-policy.cjs <npm-audit.json> [package-lock.json]');
    process.exit(2);
  }

  const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
  const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
  const result = evaluateAuditPolicy(report, lock);

  console.log('Full dependency audit totals:', JSON.stringify(result.totals));
  for (const exception of result.reviewedExceptions) {
    console.log(`${exception} [reviewed, exact-version exception]`);
  }
  if (result.violations.length) {
    console.error('Unapproved dependency advisories or report inconsistencies:');
    for (const violation of result.violations) console.error(`- ${violation}`);
    process.exit(1);
  }

  console.log('Dependency audit policy passed: all non-critical findings match reviewed exact-version exceptions; critical findings are prohibited.');
}

if (require.main === module) main();

module.exports = { APPROVED_EXCEPTIONS, evaluateAuditPolicy };
