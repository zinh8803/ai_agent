import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import ImageStudio from './image-studio';
import { pageFromPath } from './navigation';

it('exposes the local image form without fabricating an image or an installed model', () => {
  const html = renderToStaticMarkup(<ImageStudio t={(_en, vi) => vi} />);
  expect(pageFromPath('/images')).toBe('images');
  expect(html).toContain('Mô tả ảnh');
  expect(html).toContain('Chưa có model');
  expect(html).toContain('Ảnh của bạn sẽ xuất hiện ở đây');
  expect(html).not.toContain('<img');
  expect(html).toContain('disabled');
  expect(html).toContain('Seed');
  expect(html).toContain('không kèm tài liệu');
});
