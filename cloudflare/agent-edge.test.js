import test from 'node:test';
import assert from 'node:assert/strict';
import { wantsMarkdown, markdownTargetForPath } from './agent-edge.js';

test('wantsMarkdown negotiates Accept header accurately', () => {
  assert.equal(wantsMarkdown('text/markdown'), true);
  assert.equal(wantsMarkdown('text/markdown, text/html;q=0.9'), true);
  assert.equal(wantsMarkdown('text/html, application/xhtml+xml, */*;q=0.8'), false);
  assert.equal(wantsMarkdown('text/html, text/markdown;q=0.5'), false);
  assert.equal(wantsMarkdown(''), false);
});

test('markdownTargetForPath maps blog routes cleanly', () => {
  assert.deepEqual(markdownTargetForPath('/'), { mdPath: '/index.md', canonical: '/' });
  assert.deepEqual(markdownTargetForPath('/posts/20260425.html'), { mdPath: '/posts/20260425.md', canonical: '/posts/20260425.html' });
  assert.deepEqual(markdownTargetForPath('/storage-trend/'), { mdPath: '/storage-trend/index.md', canonical: '/storage-trend/' });
  assert.equal(markdownTargetForPath('/ball-moving/'), null);
});
