'use strict';

const fs = require('node:fs');
const { createRequire } = require('node:module');
const path = require('node:path');

const repoRoot = path.resolve(__dirname, '..');
const mobileRoot = path.join(repoRoot, 'mobile');
const searchPaths = [repoRoot, mobileRoot];

function resolvePackageEntry(name) {
  for (const base of searchPaths) {
    try {
      return require.resolve(name, { paths: [base] });
    } catch {
      // Continue through supported workspace resolution roots.
    }
  }
  throw new Error(`Unable to resolve ${name} from the repository or mobile workspace`);
}

function findPackageRoot(entry, expectedName) {
  let directory = path.dirname(entry);
  while (true) {
    const packageJson = path.join(directory, 'package.json');
    if (fs.existsSync(packageJson)) {
      const metadata = JSON.parse(fs.readFileSync(packageJson, 'utf8'));
      if (metadata.name === expectedName) return { directory, metadata };
    }
    const parent = path.dirname(directory);
    if (parent === directory) break;
    directory = parent;
  }
  throw new Error(`Unable to find package root for ${expectedName}`);
}

function addDomhandlerIsTagExport(file, required) {
  if (!fs.existsSync(file)) {
    if (required) throw new Error(`Required domutils compatibility entry is missing: ${file}`);
    return;
  }
  const source = fs.readFileSync(file, 'utf8');
  const marker = 'export { isTag } from "domhandler";';
  if (source.includes(marker)) return;
  fs.writeFileSync(file, `${source.trimEnd()}\n\n${marker}\n`);
}

let reactNativeSvgEntry;
try {
  reactNativeSvgEntry = resolvePackageEntry('react-native-svg');
} catch {
  // Backend-only workspace installs intentionally omit mobile dependencies.
  // The mobile postinstall hook and full root install apply the actual patch.
  process.stdout.write('Skipping domutils adapter patch: mobile workspace is not installed in this install context.\\n');
  process.exit(0);
}
const reactNativeSvgRequire = createRequire(reactNativeSvgEntry);
const cssSelectEntry = reactNativeSvgRequire.resolve('css-select');
const cssSelectRequire = createRequire(cssSelectEntry);
const entry = cssSelectRequire.resolve('domutils');
const { directory, metadata } = findPackageRoot(entry, 'domutils');
if (metadata.version !== '4.1.2') {
  throw new Error(`Expected domutils@4.1.2 for the reviewed css-select adapter bridge; found ${metadata.version}`);
}

// Verify the exact domhandler dependency used by domutils before restoring the
// adapter export required by css-select@5.2.2.
const domutilsRequire = createRequire(entry);
const domhandlerEntry = domutilsRequire.resolve('domhandler');
if (!fs.existsSync(domhandlerEntry)) {
  throw new Error('domutils@4.1.2 domhandler dependency entry is missing');
}

addDomhandlerIsTagExport(path.join(directory, 'dist', 'index.js'), true);
addDomhandlerIsTagExport(path.join(directory, 'dist', 'index.d.ts'), true);
addDomhandlerIsTagExport(path.join(directory, 'src', 'index.ts'), false);

process.stdout.write(`Patched domutils@${metadata.version} default adapter export at ${directory}\n`);
