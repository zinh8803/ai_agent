import { defineConfig } from 'vitepress';
export default defineConfig({
  title: 'LocalKnowledge Agent', description: 'Local knowledge, verifiable answers. Offline-first runtime and SDK.',
  base: '/docs/', lang: 'en-US', lastUpdated: false,
  themeConfig: {
    nav: [{ text: 'Guide', link: '/quickstart' }, { text: 'SDK', link: '/sdk' }, { text: 'Tiếng Việt', link: '/vi/quickstart' }],
    sidebar: [{ text: 'Build with local knowledge', items: [
      { text: 'Quickstart', link: '/quickstart' }, { text: 'Architecture', link: '/architecture' },
      { text: 'CLI', link: '/cli' }, { text: 'REST API', link: '/api' },
      { text: 'Developer SDK', link: '/sdk' }, { text: 'Domain Packs', link: '/domain-packs' },
      { text: 'Security', link: '/security' }, { text: 'Troubleshooting', link: '/troubleshooting' },
      { text: 'Benchmarks', link: '/benchmarks' }, { text: 'Local release', link: '/release' }
    ] }],
    search: { provider: 'local' },
    footer: { message: 'Released under the MIT License. Runs on your machine.', copyright: 'LocalKnowledge Agent contributors' }
  }
});
