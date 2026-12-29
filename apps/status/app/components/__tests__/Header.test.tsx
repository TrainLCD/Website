import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import StatusHeader from '../StatusHeader';
import Header from '@repo/site-layout/Header';
import { ServiceStatus } from '@repo/site-layout/ServiceStatus';

describe('共通ヘッダー', () => {
  it('LPではサイト内リンクを相対パスで、技術ブログを外部リンクで表示する', () => {
    const html = renderToStaticMarkup(
      <Header><ServiceStatus endpoint="/snapshot" /></Header>,
    );
    expect(html).toContain('href="/#devices"');
    expect(html).toContain('href="https://status.trainlcd.app"');
    expect(html).toContain('無料でダウンロード');
    expect(html).toMatch(/href="https:\/\/tech\.trainlcd\.app"[^>]*target="_blank"[^>]*rel="noopener noreferrer"[^>]*>技術ブログ<\/a>/);
  });

  it('Statusは言語切り替えを表示し、障害情報への自己リンクを表示しない', () => {
    const html = renderToStaticMarkup(<StatusHeader locale="en" />);
    expect(html).toContain('href="https://trainlcd.app/#devices"');
    expect(html).toContain('href="https://trainlcd.app/#download"');
    expect(html).toContain('Switch to Japanese');
    expect(html).toContain('>日本語</button>');
    expect(html).toContain('>English</button>');
    expect(html).toContain('Download for free');
    expect(html).toMatch(/href="https:\/\/tech\.trainlcd\.app"[^>]*target="_blank"[^>]*rel="noopener noreferrer"[^>]*>Tech Blog<\/a>/);
    expect(html).not.toContain('href="/"');
    expect(html).not.toContain('href="https://status.trainlcd.app"');
  });
});
