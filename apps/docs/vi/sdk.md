# SDK cho lập trình viên

SDK chạy trong Node.js, không cần HTTP server hay giao diện web. `pnpm release:pack` tạo tarball local; chưa phát hành package lên registry trong công việc này.

```ts
import { createLocalKnowledgeRuntime } from '@zinh8803/sdk';
const runtime = createLocalKnowledgeRuntime({ dataDir: './my-data' });
try {
  const kb = runtime.createKnowledgeBase({ name: 'Hướng dẫn' });
  await runtime.importDocumentBuffer({
    knowledgeBaseId: kb.id, filename: 'guide.txt',
    content: Buffer.from('Cổng dịch vụ là 4317.')
  });
  const agent = runtime.createAgent({ name: 'Trợ lý', knowledgeBaseId: kb.id, mode: 'lite' });
  const result = await runtime.ask({ agentId: agent.id, question: 'Cổng dịch vụ là gì?' });
  console.log(result.answer, result.citations);
} finally { runtime.close(); }
```

`ask({ onToken })` cung cấp token theo luồng; promise trả đáp án cuối, citation và thông tin lần chạy. Truyền AbortSignal hoặc gọi `cancelRun(runId)` để hủy; đợi công việc kết thúc trước khi `close()`. Agent giữ token đến khi kiểm chứng hoàn tất.

## Provider và công cụ

Truyền `ChatProvider` hoặc `EmbeddingProvider` qua cấu hình runtime. Hợp đồng được xuất từ `@zinh8803/sdk`. Chat provider phải thực hiện status/list/pull/generate/stream, tôn trọng AbortSignal và xác nhận tải model.

Đăng ký công cụ bằng `runtime.tools.register({ name, description, inputSchema, outputSchema, permission: 'read', timeoutMs, execute })`. Thêm tên vào `agent.enabledTools`, sau đó truyền `toolCalls: [{ name, input }]` vào lần hỏi Agent. Công cụ vẫn phải lọc kho kiến thức; kết quả công cụ không tự trở thành bằng chứng citation tin cậy.

## Gói chuyên ngành và bộ nhớ

`runtime.domainPacks` hỗ trợ `import`, `list`, `get`, `export`, `rebuild`, `uninstall`. `validateDomainPack(bytes)` kiểm tra không cài; `createDomainPackFromDirectory(path)` tạo gói từ thư mục. ID trùng bị từ chối.

`runtime.memory` có `window`, `rename`, `delete`, `export`. `runtime.regenerate(conversationId, agentId, signal, responseEffort)` giữ đáp án trước và thêm bản trả lời mới, không lặp lại câu hỏi. `responseEffort` tùy chọn không đổi cấu hình trợ lý.

Ví dụ: `pnpm --filter @zinh8803/examples sdk`, `pnpm --filter @zinh8803/examples run tool`, `pnpm --filter @zinh8803/examples run pack`. Ví dụ SDK/gói dùng thư mục tạm riêng.
