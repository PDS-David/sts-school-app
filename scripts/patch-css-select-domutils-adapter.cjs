'use strict';

const fs = require('node:fs');
const path = require('node:path');

function packageVersion(entry, expectedName) {
  let directory = path.dirname(entry);
  while (true) {
    const packageJson = path.join(directory, 'package.json');
    if (fs.existsSync(packageJson)) {
      const metadata = JSON.parse(fs.readFileSync(packageJson, 'utf8'));
      if (metadata.name === expectedName) return metadata.version;
    }
    const parent = path.dirname(directory);
    if (parent === directory) break;
    directory = parent;
  }
  throw new Error(`Unable to locate package metadata for ${expectedName}`);
}

function replaceOnce(source, before, after, label) {
  const first = source.indexOf(before);
  if (first < 0 || source.indexOf(before, first + before.length) >= 0) {
    throw new Error(`Expected exactly one ${label} marker while patching css-select`);
  }
  return source.slice(0, first) + after + source.slice(first + before.length);
}

function patchAdapter(file, mode) {
  if (!fs.existsSync(file)) throw new Error(`Missing css-select ${mode} entry: ${file}`);
  let source = fs.readFileSync(file, 'utf8');
  if (source.includes('adapter: defaultAdapter') && source.includes('defaultAdapter')) return;

  if (!source.includes('adapter: DomUtils')) {
    throw new Error(`Unexpected css-select ${mode} adapter layout; refusing an unverified patch`);
  }

  if (mode === 'esm') {
    const importLine = 'import * as DomUtils from "domutils";';
    if (!source.includes(importLine)) {
      throw new Error('Expected css-select ESM DomUtils import was not found');
    }
    source = source.replace(
      importLine,
      importLine + '\nimport { isTag } from "domhandler";',
    );
    source = replaceOnce(
      source,
      'const defaultOptions = {',
      'const defaultAdapter = Object.assign(Object.create(null), DomUtils, { isTag });\nconst defaultOptions = {',
      'ESM defaultOptions',
    );
  } else {
    source = replaceOnce(
      source,
      'const defaultOptions = {',
      'const defaultAdapter = Object.assign(Object.create(null), DomUtils, { isTag: require("domhandler").isTag });\nconst defaultOptions = {',
      'CommonJS defaultOptions',
    );
  }

  source = source.replaceAll('adapter: DomUtils', 'adapter: defaultAdapter');
  source = source.replaceAll('opts.adapter ??= DomUtils', 'opts.adapter ??= defaultAdapter');
  source = source.replaceAll(
    'opts.adapter ?? (opts.adapter = DomUtils)',
    'opts.adapter ?? (opts.adapter = defaultAdapter)',
  );

  if (!source.includes('adapter: defaultAdapter') || !source.includes('defaultAdapter')) {
    throw new Error(`Failed to install the ${mode} default adapter compatibility shim`);
  }
  fs.writeFileSync(file, source);
}

const cssSelectEntry = require.resolve('css-select');
const domutilsEntry = require.resolve('domutils');
const cssSelectVersion = packageVersion(cssSelectEntry, 'css-select');
const domutilsVersion = packageVersion(domutilsEntry, 'domutils');
if (cssSelectVersion !== '5.2.2' || domutilsVersion !== '4.1.2') {
  throw new Error(`Unexpected DOM parser versions: css-select@${cssSelectVersion}, domutils@${domutilsVersion}`);
}

const libDirectory = path.dirname(cssSelectEntry);
patchAdapter(path.join(libDirectory, 'index.js'), 'cjs');
patchAdapter(path.join(libDirectory, 'esm', 'index.js'), 'esm');
