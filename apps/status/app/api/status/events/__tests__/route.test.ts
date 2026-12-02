import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { POST } from '../route';
import { applyStatusEvents, refreshSnapshots, type StatusEventPayload } from '@/server/lib/statusEvents';

vi.mock('@/server/lib/statusEvents', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/server/lib/statusEvents')>(),
  applyStatusEvents: vi.fn(),
  refreshSnapshots: vi.fn(),
}));

const payload: StatusEventPayload = {
  services: [{ serviceId: 'tts', status: 'operational', summary: { ja: '正常', en: 'OK' } }],
};

function post(body: unknown, key?: string): Promise<Response> {
  return POST(new NextRequest('http://localhost/api/status/events', {
    method: 'POST', headers: key ? { 'x-api-key': key } : {}, body: JSON.stringify(body),
  }));
}

describe('POST /api/status/events', () => {
  beforeEach(() => vi.stubEnv('STATUS_UPDATE_API_KEY', 'test-api-key'));
  afterEach(() => { vi.unstubAllEnvs(); vi.resetAllMocks(); });

  it.each([undefined, 'wrong', 'bad-key-here'])('無効な API キーを拒否する (%s)', async (key) => {
    expect((await post(payload, key)).status).toBe(401);
    expect(applyStatusEvents).not.toHaveBeenCalled();
  });

  it('正しいキーを検証し、更新を適用する', async () => {
    expect((await post(payload, 'test-api-key')).status).toBe(200);
    expect(applyStatusEvents).toHaveBeenCalledWith(payload);
  });

  it('開発環境で API キーを省略できる', async () => {
    vi.stubEnv('STATUS_UPDATE_API_KEY', '');
    expect((await post(payload)).status).toBe(200);
  });

  it('本番で API キーが未設定のときは更新を拒否する', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('STATUS_UPDATE_API_KEY', '');
    expect((await post(payload)).status).toBe(503);
    expect(applyStatusEvents).not.toHaveBeenCalled();
  });

  it('明示的な再同期は D1 のデータを変更せず、失敗を報告する', async () => {
    expect((await post({ refresh: true }, 'test-api-key')).status).toBe(200);
    expect(refreshSnapshots).toHaveBeenCalledOnce();
    vi.mocked(refreshSnapshots).mockRejectedValueOnce(new Error('KV unavailable'));
    expect((await post({ refresh: true }, 'test-api-key')).status).toBe(500);
    expect(applyStatusEvents).not.toHaveBeenCalled();
  });
  it('DB の更新に失敗すると 500 を返す', async () => {
    vi.mocked(applyStatusEvents).mockRejectedValueOnce(new Error('D1 unavailable'));
    expect((await post(payload, 'test-api-key')).status).toBe(500);
  });
  describe('バリデーション', () => {
    it('空のリクエストボディの場合、400エラーを返す', async () => {
      const request = new NextRequest('http://localhost:3000/api/status/events', {
        method: 'POST',
        headers: {
          'x-api-key': 'test-api-key',
        },
        body: JSON.stringify({}),
      });

      const response = await POST(request);
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.error).toContain('services または incidents');
    });

    it('services が配列でない場合、400エラーを返す', async () => {
      const request = new NextRequest('http://localhost:3000/api/status/events', {
        method: 'POST',
        headers: {
          'x-api-key': 'test-api-key',
        },
        body: JSON.stringify({
          services: 'invalid',
        }),
      });

      const response = await POST(request);
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.error).toContain('配列である必要があります');
    });

    it('service の status が不正な場合、400エラーを返す', async () => {
      const request = new NextRequest('http://localhost:3000/api/status/events', {
        method: 'POST',
        headers: {
          'x-api-key': 'test-api-key',
        },
        body: JSON.stringify({
          services: [
            {
              serviceId: 'test-service',
              status: 'invalid-status',
              summary: {
                ja: 'テストサマリー',
                en: 'Test summary',
              },
            },
          ],
        }),
      });

      const response = await POST(request);
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.error).toContain('services の形式が正しくありません');
    });

    it('service の summary が LocaleText でない場合、400エラーを返す', async () => {
      const request = new NextRequest('http://localhost:3000/api/status/events', {
        method: 'POST',
        headers: {
          'x-api-key': 'test-api-key',
        },
        body: JSON.stringify({
          services: [
            {
              serviceId: 'test-service',
              status: 'operational',
              summary: 'invalid',
            },
          ],
        }),
      });

      const response = await POST(request);
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.error).toContain('services の形式が正しくありません');
    });

    it('incident の impact が不正な場合、400エラーを返す', async () => {
      const request = new NextRequest('http://localhost:3000/api/status/events', {
        method: 'POST',
        headers: {
          'x-api-key': 'test-api-key',
        },
        body: JSON.stringify({
          incidents: [
            {
              impact: 'invalid-impact',
              affectedServiceIds: ['service1'],
              title: { ja: 'タイトル', en: 'Title' },
              description: { ja: '説明', en: 'Description' },
              startedAt: '2024-01-01T00:00:00Z',
            },
          ],
        }),
      });

      const response = await POST(request);
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.error).toContain('incidents の形式が正しくありません');
    });

    it('incident の affectedServiceIds が空配列の場合、400エラーを返す', async () => {
      const request = new NextRequest('http://localhost:3000/api/status/events', {
        method: 'POST',
        headers: {
          'x-api-key': 'test-api-key',
        },
        body: JSON.stringify({
          incidents: [
            {
              impact: 'outage',
              affectedServiceIds: [],
              title: { ja: 'タイトル', en: 'Title' },
              description: { ja: '説明', en: 'Description' },
              startedAt: '2024-01-01T00:00:00Z',
            },
          ],
        }),
      });

      const response = await POST(request);
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.error).toContain('incidents の形式が正しくありません');
    });
  });

});
