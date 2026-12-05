import React from 'react';
import { expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import MarkdownContent from './markdown';

it('renders source text and code while dropping executable HTML and remote images',()=>{
  const html=renderToStaticMarkup(<MarkdownContent>{'<script>alert(1)</script>\n\n[bad](javascript:alert%281%29)\n\n![tracking](https://evil.example/pixel)\n\n**Source** [1]\n\n```js\nconst count = 1;\n```'}</MarkdownContent>);
  expect(html).not.toContain('<script');expect(html).not.toContain('javascript:');expect(html).not.toContain('<img');expect(html).toContain('<strong>Source</strong>');expect(html).toContain('hljs');
});
