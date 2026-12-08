import { defineConfig } from 'vitepress';
const pages = [
  ['quickstart', 'Quickstart', 'Bắt đầu'], ['data-guide', 'Domain data', 'Dữ liệu theo lĩnh vực'],
  ['image-generation', 'Create images locally', 'Tạo ảnh trên máy'],
  ['architecture', 'Architecture', 'Kiến trúc'], ['cli', 'CLI', 'Dòng lệnh CLI'],
  ['api', 'REST API', 'REST API'], ['sdk', 'Developer SDK', 'SDK cho lập trình viên'],
  ['domain-packs', 'Domain Packs', 'Gói chuyên ngành'], ['security', 'Security', 'Bảo mật'],
  ['troubleshooting', 'Troubleshooting', 'Khắc phục lỗi'], ['benchmarks', 'Benchmarks', 'Đo hiệu năng'],
  ['release', 'Local release', 'Phát hành local']
];
export default defineConfig({
  title: 'LocalKnowledge Agent', base: '/docs/', lastUpdated: false,
  locales: {
    root: {
      label: 'English', lang: 'en-US', description: 'Local knowledge, verifiable answers.',
      themeConfig: {
        nav: [{ text: 'Guide', link: '/quickstart' }, { text: 'SDK', link: '/sdk' }],
        sidebar: [{ text: 'Build with local knowledge', items: pages.map(([slug, en]) => ({ text: en!, link: `/${slug}` })) }],
        footer: { message: 'Released under the MIT License. Runs on your machine.' }
      }
    },
    vi: {
      label: 'Tiếng Việt', lang: 'vi', link: '/vi/', description: 'Hỏi đáp tài liệu trên máy, có nguồn kiểm chứng.',
      themeConfig: {
        nav: [{ text: 'Hướng dẫn', link: '/vi/quickstart' }, { text: 'SDK', link: '/vi/sdk' }],
        sidebar: [{ text: 'Làm việc với tri thức local', items: pages.map(([slug, , vi]) => ({ text: vi!, link: `/vi/${slug}` })) }],
        outline: { label: 'Trong trang này' }, docFooter: { prev: 'Trang trước', next: 'Trang sau' },
        darkModeSwitchLabel: 'Giao diện', sidebarMenuLabel: 'Danh mục', returnToTopLabel: 'Về đầu trang', langMenuLabel: 'Ngôn ngữ',
        footer: { message: 'Phát hành theo giấy phép MIT. Chạy trên máy của bạn.' }
      }
    }
  },
  themeConfig: { search: { provider: 'local' } }
});
