import { afterEach, expect, it, vi } from 'vitest';
import { checkToken, publishPullRequest } from '../../src/lib/data/github';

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
