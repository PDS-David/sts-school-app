const test = require('node:test');
const assert = require('node:assert/strict');
const { APPROVED_EXCEPTIONS, evaluateAuditPolicy } = require('../scripts/security/check-dependency-audit-policy.cjs');

function fixture() {
  const vulnerabilities = {};
  const packages = {};
  const totals = { low: 0, moderate: 0, high: 0, critical: 0 };

  for (const [severity, names] of Object.entries(APPROVED_EXCEPTIONS)) {
    for (const [name, versions] of Object.entries(names)) {
      const nodePath = `node_modules/${name}`;
      packages[nodePath] = { version: versions[0] };
      vulnerabilities[name] = { severity, nodes: [nodePath] };
      totals[severity] += 1;
    }
  }

  return {
    report: { metadata: { vulnerabilities: totals }, vulnerabilities },
    lock: { packages },
  };
}

test('accepts only the exact reviewed dependency exception versions', () => {
  const { report, lock } = fixture();
  const result = evaluateAuditPolicy(report, lock);
  assert.deepEqual(result.violations, []);
  const approvedCount = Object.values(APPROVED_EXCEPTIONS).reduce((sum, packages) => sum + Object.keys(packages).length, 0);
  assert.equal(result.reviewedExceptions.length, approvedCount);
});

test('rejects an exception package installed at an unapproved version', () => {
  const { report, lock } = fixture();
  lock.packages['node_modules/@expo/cli'].version = '56.1.28';
  const result = evaluateAuditPolicy(report, lock);
  assert.ok(result.violations.some(message => message.includes('@expo/cli')));
});

test('rejects a newly introduced moderate finding without an exact-version exception', () => {
  const { report, lock } = fixture();
  report.vulnerabilities['new-package'] = {
    severity: 'moderate',
    nodes: ['node_modules/new-package'],
  };
  lock.packages['node_modules/new-package'] = { version: '1.0.0' };
  report.metadata.vulnerabilities.moderate += 1;
  const result = evaluateAuditPolicy(report, lock);
  assert.ok(result.violations.some(message => message.includes('new-package')));
});

test('rejects critical findings even if their package is otherwise listed', () => {
  const { report, lock } = fixture();
  report.vulnerabilities['@expo/cli'].severity = 'critical';
  report.metadata.vulnerabilities.high -= 1;
  report.metadata.vulnerabilities.critical += 1;
  const result = evaluateAuditPolicy(report, lock);
  assert.ok(result.violations.some(message => message.includes('CRITICAL @expo/cli')));
});


test('rejects a newly introduced high finding without an exact-version exception', () => {
  const { report, lock } = fixture();
  report.vulnerabilities['new-high-package'] = {
    severity: 'high',
    nodes: ['node_modules/new-high-package'],
  };
  lock.packages['node_modules/new-high-package'] = { version: '1.0.0' };
  report.metadata.vulnerabilities.high += 1;
  const result = evaluateAuditPolicy(report, lock);
  assert.ok(result.violations.some(message => message.includes('new-high-package')));
});
