const assert = require('node:assert/strict');
const test = require('node:test');
const cssSelect = require('css-select');
const { Element } = require('domhandler');

function append(parent, child) {
  parent.children.push(child);
  child.parent = parent;
}

test('css-select 5 uses the domutils 4 adapter with domhandler isTag compatibility', () => {
  const root = new Element('svg', {}, []);
  const group = new Element('g', {}, []);
  const target = new Element('path', { class: 'target' }, []);
  append(root, group);
  append(group, target);

  assert.deepEqual(cssSelect.selectAll('path.target', root), [target]);
  assert.equal(cssSelect.is(target, 'path.target'), true);
});

test('patched default adapter traverses deep trees without recursive stack failure', () => {
  const root = new Element('div', {}, []);
  let cursor = root;
  for (let index = 0; index < 12000; index += 1) {
    const next = new Element('div', {}, []);
    append(cursor, next);
    cursor = next;
  }
  const target = new Element('span', { class: 'deep-target' }, []);
  append(cursor, target);

  assert.equal(cssSelect.selectOne('span.deep-target', root), target);
  assert.deepEqual(cssSelect.selectAll('span.deep-target', [root, target]), [target]);
});
