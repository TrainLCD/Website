import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { parse } from 'parse5';

function* descendants(node) {
  for (const child of node.childNodes ?? []) {
    yield child;
    yield* descendants(child);
  }
}

function only(root, description, matches) {
  const nodes = [...descendants(root)].filter(matches);
  assert.equal(nodes.length, 1, description);
  return nodes[0];
}

const attr = (node, name) => node.attrs?.find(a => a.name === name)?.value;

test('the form header displays the approved filter-free TrainLCD SVG', async () => {
  const assets = new URL('./public/', import.meta.url);
  const page = parse(await readFile(new URL('index.html', assets), 'utf8'));
  const header = only(page, 'expected one header', n => n.tagName === 'header');
  const brand = only(header, 'expected the TrainLCD home link in the header',
    n => n.tagName === 'a' && attr(n, 'href') === 'https://trainlcd.app/');
  const logo = only(brand, 'expected one logo image in the home link', n => n.tagName === 'img');
  assert.equal(attr(logo, 'src'), '/logo.svg');
  assert.equal(attr(logo, 'srcset'), undefined, 'srcset can override the logo');
  assert.ok(![...descendants(brand)].some(n => n.tagName === 'picture'),
    'picture sources can override the logo');

  // Pin the official artwork restored in 0226461, including its vector-only contents.
  const bytes = await readFile(new URL(attr(logo, 'src').slice(1), assets));
  assert.equal(createHash('sha256').update(bytes).digest('hex'),
    'ccafb1b9c00fe45c63d98228f2530109bf7a5973ffe84cedb2443c8e44849131',
    'public/logo.svg must match the approved artwork from 0226461');
});

test('ヘッダーとフッターから技術ブログを別タブで開ける', async () => {
  const page = parse(await readFile(new URL('./public/index.html', import.meta.url), 'utf8'));
  for (const tag of ['header', 'footer']) {
    const section = only(page, tag, n => n.tagName === tag);
    const blog = only(section, tag + ' の技術ブログ', n =>
      n.tagName === 'a' && attr(n, 'href') === 'https://tech.trainlcd.app');
    assert.equal(blog.childNodes[0].value, '技術ブログ');
    assert.equal(attr(blog, 'target'), '_blank');
    assert.equal(attr(blog, 'rel'), 'noopener noreferrer');
  }
});
