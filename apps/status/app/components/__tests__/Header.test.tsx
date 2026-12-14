import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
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

  it('statusでは言語を引き継ぎ、障害情報だけがstatus内を指す', () => {
    const html = renderToStaticMarkup(
      <Header locale="en" lpOrigin="https://trainlcd.app">
        <ServiceStatus local locale="en" endpoint="/api/status/snapshot?locale=en" />
      </Header>,
    );
    expect(html).toContain('href="https://trainlcd.app/#devices"');
    expect(html).toContain('href="https://trainlcd.app/#download"');
    expect(html).toContain('href="/"');
    expect(html).toContain('Download for free');
  });
});
