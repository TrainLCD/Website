import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import Footer from '@repo/site-layout/Footer';

describe('status の共通フッター', () => {
  it.each([
    ['ja', 'できること', '障害情報'],
    ['en', 'Features', 'Service status'],
  ] as const)('%s のリンクが正しいサイトを指す', (locale, features, status) => {
    const html = renderToStaticMarkup(createElement(Footer, { locale, site: 'status' }));
    expect(html).toMatch(new RegExp(`href="https://trainlcd.app/#features"[^>]*>${features}</a>`));
    expect(html).toMatch(new RegExp(`href="/"[^>]*>${status}</a>`));
  });
});
