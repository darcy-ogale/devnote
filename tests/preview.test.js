import test from 'node:test';
import assert from 'node:assert/strict';
import { notePreview } from '../src/lib/utils.js';

test('a note preview reads as plain words, without Markdown marks', () => {
  const content = '## Buttons\n- [x] primary\n- [ ] ghost\n1. hover\n\n```js\nconst a = `1`;\n```\n> **keep** [the docs](https://example.com)';
  assert.equal(notePreview(content), 'Buttons primary ghost hover const a = 1; keep the docs');
});

test('a note preview is short, and an empty note says so', () => {
  assert.equal(notePreview('word '.repeat(100)).length, 120);
  assert.equal(notePreview(''), 'Empty note');
  assert.equal(notePreview('```\n```'), 'Empty note');
});
