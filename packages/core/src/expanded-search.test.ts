import { expect, it } from 'vitest';
import { expandedSearchQuery } from './expanded-search.js';

it('retrieves the concept rather than example formatting, without rewriting ordinary questions', () => {
  expect(expandedSearchQuery('Giải thích tính đóng gói và cho ví dụ code C# với lớp BankAccount')).toBe('tính đóng gói');
  expect(expandedSearchQuery('Explain encapsulation and give an example in Python')).toBe('encapsulation');
  expect(expandedSearchQuery('Cho ví dụ về kế thừa bằng Java')).toBe('kế thừa');
  expect(expandedSearchQuery('Không dùng kế thừa, tại sao?')).toBe('Không dùng kế thừa, tại sao?');
});
