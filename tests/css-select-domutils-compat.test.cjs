const assert = require('node:assert/strict');
const path = require('node:path');
const { createRequire } = require('node:module');
const { pathToFileURL } = require('node:url');
const test = require('node:test');

const root = path.resolve(__dirname, '..');
const mobile = path.join(root, 'mobile');
const cssSelectEntry = require.resolve('css-select', { paths: [root, mobile] });
const cssSelectRequire = createRequire(cssSelectEntry);
const cssSelect = cssSelectRequire('css-select');
const domhandler = cssSelectRequire('domhandler');
const domutilsEntry = cssSelectRequire.resolve('domutils');

function append(parent, child) {
  parent.children.push(child);
  child.parent = parent;
}

test('patched domutils exposes isTag to css-select CJS and ESM adapters', async () => {
  const cjsDomutils = cssSelectRequire('domutils');
  const esmDomutils = await import(pathToFileURL(domutilsEntry).href);
  assert.equal(typeof cjsDomutils.isTag, 'function');
  assert.equal(typeof esmDomutils.isTag, 'function');

  const element = new domhandler.Element('path', { class: 'target' }, []);
  assert.equal(esmDomutils.isTag(element), true);
  assert.equal(esmDomutils.isTag(new domhandler.Text('not a tag')), false);
});

test('css-select@5.2.2 selects domhandler 5 nodes with the patched domutils 4 adapter', async () => {
  const rootNode = new domhandler.Element('svg', {}, []);
  const group = new domhandler.Element('g', {}, []);
  const target = new domhandler.Element('path', { class: 'target' }, []);
  append(rootNode, group);
  append(group, target);

  assert.deepEqual(cssSelect.selectAll('path.target', rootNode), [target]);
  assert.equal(cssSelect.is(target, 'path.target'), true);

  const esmCssSelect = await import('css-select');
  assert.deepEqual(esmCssSelect.selectAll('path.target', rootNode), [target]);
  assert.equal(esmCssSelect.is(target, 'path.target'), true);
});

test('patched domutils removes nested and duplicate selector contexts safely', () => {
  const rootNode = new domhandler.Element('div', {}, []);
  let cursor = rootNode;
  for (let index = 0; index < 6000; index += 1) {
    const child = new domhandler.Element('div', {}, []);
    append(cursor, child);
    cursor = child;
  }
  const target = new domhandler.Element('span', { class: 'deep-target' }, []);
  append(cursor, target);

  assert.deepEqual(cssSelect.selectAll('span.deep-target', [rootNode, target, target]), [target]);
  assert.equal(cssSelect.selectOne('span.deep-target', rootNode), target);
});

test('patched domutils handles a wide selector context without dropping sibling nodes', () => {
  const nodes = [];
  for (let index = 0; index < 12000; index += 1) {
    nodes.push(new domhandler.Element('span', { 'data-index': String(index) }, []));
  }
  const result = cssSelect.selectAll('span[data-index]', nodes);
  assert.equal(result.length, 12000);
  assert.equal(result[11999].attribs['data-index'], '11999');
});
