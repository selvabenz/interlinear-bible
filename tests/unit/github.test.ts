import { afterEach, expect, it, vi } from 'vitest';
import { checkToken, publishPullRequest } from '../../src/lib/data/github';
import type { TranslationInfo } from '../../src/lib/pipeline/types';

afterEach(() => vi.unstubAllGlobals());

it('explains a rejected token without exposing it', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ message: 'Bad credentials' }, { status: 401 })));
  await expect(checkToken('private-test-token', 'owner/repo')).rejects.toThrow('GitHub: The GitHub token was not accepted (401). Check it in Settings.');
});

it('identifies the failed publishing step and required permissions', async () => {
  vi.stubGlobal('fetch', vi.fn()
    .mockResolvedValueOnce(Response.json({ default_branch: 'main', permissions: { push: true } }))
    .mockResolvedValueOnce(Response.json({ login: 'maintainer' }))
    .mockResolvedValueOnce(Response.json({ object: { sha: 'head' } }))
    .mockResolvedValueOnce(Response.json({ tree: { sha: 'base-tree' } }))
    .mockResolvedValueOnce(Response.json({ message: 'Resource not accessible by personal access token' }, { status: 403 })));
  await expect(publishPullRequest({
    token: 'private-test-token', repo: 'owner/repo', branch: 'import', title: 'Import', body: '',
    files: { 'content/book.usfm': 'text' }, maps: {}
  })).rejects.toThrow(/GitHub \(POST \/git\/blobs\): 403 .*Resource owner.*Contents and Pull requests/);
});

it('registers a new translation with its book using the latest repository catalog', async () => {
  const translation: TranslationInfo = { id: 'hi-irv-hindi', name: 'IRV Hindi', shortName: 'IRV Hindi', language: 'hi', licence: 'CC BY-SA 4.0', attribution: 'Publisher', sources: { NT: ['grc-tr', 'grc-ugnt'], OT: ['hbo-wlc', 'hbo-uhb'] } };
  const catalog = { translations: [{ ...translation, id: 'ta-irv', language: 'ta', name: 'Tamil' }], sources: [{ id: 'source' }], custom: 'preserved' };
  const sent: { url: string; body?: Record<string, unknown> }[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
    const body = init.body ? JSON.parse(String(init.body)) as Record<string, unknown> : undefined;
    sent.push({ url, body });
    if (url.endsWith('/owner/repo')) return Response.json({ default_branch: 'main', permissions: { push: true } });
    if (url.endsWith('/user')) return Response.json({ login: 'owner' });
    if (url.endsWith('/git/ref/heads/main')) return Response.json({ object: { sha: 'latest-head' } });
    if (url.endsWith('/git/commits/latest-head')) return Response.json({ tree: { sha: 'latest-tree' } });
    if (url.includes('/contents/content/catalog.json')) {
      expect(url).toContain('ref=latest-head');
      return Response.json({ content: Buffer.from(JSON.stringify(catalog)).toString('base64'), encoding: 'base64' });
    }
    if (url.endsWith('/pulls')) return Response.json({ html_url: 'https://github.com/owner/repo/pull/1', number: 1 });
    return Response.json({ sha: 'created' });
  }));
  await publishPullRequest({ token: 'test', repo: 'owner/repo', branch: 'new', title: 'Import', body: '',
    translation, files: { 'content/translations/hi-irv-hindi/PHM.aligned.usfm': 'new book' }, maps: {} });
  const blobs = sent.filter((s) => s.url.endsWith('/git/blobs')).map((s) => Buffer.from(String(s.body!.content), 'base64').toString('utf8'));
  const written = JSON.parse(blobs.find((b) => b.startsWith('{'))!);
  expect(written).toEqual({ ...catalog, translations: [...catalog.translations, translation] });
  const tree = sent.find((s) => s.url.endsWith('/git/trees'))!.body!;
  expect(tree.base_tree).toBe('latest-tree');
  expect(tree.tree).toEqual(expect.arrayContaining([expect.objectContaining({ path: 'content/catalog.json' }), expect.objectContaining({ path: 'content/translations/hi-irv-hindi/PHM.aligned.usfm' })]));
});
