import { expect, it } from 'vitest';
import { KeywordQueryRewriter } from './query-rewriter.js';

it('rewrites VI/EN queries without repeating alternatives and respects cancellation', async () => {
  const rewriter = new KeywordQueryRewriter();
  const question = 'Please explain Yii2 routing rules';
  const first = await rewriter.rewrite({ question, previousQueries: [question] });
  expect(first).toBe('Yii2 routing rules');
  const second = await rewriter.rewrite({ question, previousQueries: [question, first!] });
  expect(second).toBe('Yii2 routing');
  expect(
    await rewriter.rewrite({ question, previousQueries: [question, first!, second!] })
  ).toBeNull();
  expect(
    await rewriter.rewrite({ question: 'Vui lòng giải thích Yii2 routing', previousQueries: [] })
  ).toBe('Yii2 routing');
  await expect(
    rewriter.rewrite({ question, previousQueries: [], signal: AbortSignal.abort() })
  ).rejects.toThrow();
});
