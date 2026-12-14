import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import StatusHeader from '../StatusHeader';
import Header from '@repo/site-layout/Header';
import { ServiceStatus } from '@repo/site-layout/ServiceStatus';

describe('共通ヘッダー', () => {
  it('LPのナビゲーションは同じサイト内を指す', () => {
    const html = renderToStaticMarkup(
      <Header><ServiceStatus endpoint="/snapshot" /></Header>,
    );
    expect(html).toContain('href="/#devices"');
    expect(html).toContain('href="https://status.trainlcd.app"');
    expect(html).toContain('無料でダウンロード');
  });

  it('Statusは言語切り替えを表示し、障害情報への自己リンクを表示しない', () => {
    const html = renderToStaticMarkup(<StatusHeader locale="en" />);
    expect(html).toContain('href="https://trainlcd.app/#devices"');
    expect(html).toContain('href="https://trainlcd.app/#download"');
    expect(html).toContain('Switch to Japanese');
    expect(html).toContain('>日本語</button>');
    expect(html).toContain('>English</button>');
    expect(html).toContain('Download for free');
    expect(html).not.toContain('href="/"');
    expect(html).not.toContain('href="https://status.trainlcd.app"');
  });
});
