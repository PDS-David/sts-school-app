import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const workflow = readFileSync(path.join(root, '.github/workflows/nerdc-topic-source-material.yml'), 'utf8');

test('JSS2 source audit is branch-scoped and runs after verified NERDC extraction', () => {
  assert.match(workflow, /pull_request:/);
  assert.match(workflow, /github\.head_ref == 'curriculum\/jss2-complete-integration-20261222'/);
  assert.match(workflow, /needs: extract-verified-topic-source-material/);
  assert.match(workflow, /scripts\/audit_jss2_source_archive\.py/);
  assert.match(workflow, /JSS2-original\.zip/);
  assert.match(workflow, /JSS2_import_rows\.json/);
  assert.match(workflow, /target_branch="\$\{GITHUB_HEAD_REF:-\$GITHUB_REF_NAME\}"/);
});
