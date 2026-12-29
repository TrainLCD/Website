import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import Footer from '@repo/site-layout/Footer';

describe('status の共通フッター', () => {
  it.each([
    ['ja', 'できること', '障害情報', '技術ブログ'],
    ['en', 'Features', 'Service status', 'Tech Blog'],
  ] as const)('%s のリンクが正しいサイトを指す', (locale, features, status, blog) => {
    const html = renderToStaticMarkup(createElement(Footer, { locale, site: 'status' }));
    expect(html).toMatch(new RegExp(`href="https://trainlcd.app/#features"[^>]*>${features}</a>`));
    expect(html).toMatch(new RegExp(`href="/"[^>]*>${status}</a>`));
    expect(html).toMatch(new RegExp(`href="https://tech\\.trainlcd\\.app"[^>]*target="_blank"[^>]*rel="noopener noreferrer"[^>]*>${blog}</a>`));
  });
});
