# PROJECT SPECIFICATION — LOCAL KNOWLEDGE AI AGENT RUNTIME

## 1. Tổng quan dự án

**Tên dự án tạm thời:** LocalKnowledge Agent

**Loại dự án:** Open Source AI Agent Runtime.

**License:** MIT.

**Mô hình phát hành:** Miễn phí, mã nguồn mở, donate tự nguyện.

Xây dựng một AI Agent Runtime chạy hoàn toàn trên máy tính cá nhân, có khả năng tiếp nhận, lưu trữ, truy xuất và trả lời câu hỏi dựa trên kho kiến thức chuyên biệt do người dùng cung cấp.

Hệ thống không yêu cầu API Key, không bắt buộc sử dụng dịch vụ cloud, không cần huấn luyện lại AI Model.

Sản phẩm bao gồm:

- Core Agent Runtime.
- Knowledge Engine.
- Local AI Model Provider.
- Domain Pack System.
- REST API.
- Web Playground.
- Developer SDK.
- CLI.

## 2. Mục tiêu dự án

- Xây dựng AI Agent Runtime độc lập.
- Hỗ trợ hỏi đáp kiến thức theo từng lĩnh vực.
- Cho phép người dùng tự xây dựng kho kiến thức.
- Trả lời dựa trên tài liệu có nguồn gốc rõ ràng.
- Hạn chế AI hallucination.
- Hỗ trợ tiếng Việt và tiếng Anh.
- Chạy offline sau khi cài đặt và tải model.
- Không gửi dữ liệu người dùng ra bên ngoài.
- Tối ưu tài nguyên CPU và RAM.
- Dễ dàng tích hợp vào các dự án khác thông qua SDK.
- Cho phép cộng đồng phát triển và chia sẻ Domain Pack.

## 3. Đối tượng sử dụng

- Lập trình viên.
- Nhân viên văn phòng.
- Sinh viên.
- Giáo viên.
- Doanh nghiệp có tài liệu nội bộ.
- Người dùng muốn xây dựng trợ lý AI cá nhân.
- Nhà phát triển muốn tích hợp AI hỏi đáp vào ứng dụng.

## 4. Công nghệ sử dụng

| Thành phần | Công nghệ |
|---|---|
| Language | TypeScript |
| Runtime | Node.js |
| Package Manager | pnpm |
| Architecture | Modular Monorepo |
| Local LLM | Ollama |
| Default Chat Model | Qwen3 4B |
| Lightweight Model | Qwen3 1.7B |
| Embedding Model | BGE-M3 |
| Database | SQLite |
| Vector Search | sqlite-vec |
| Keyword Search | SQLite FTS5 |
| Backend | Hono |
| Frontend | React + Vite |
| Styling | Tailwind CSS |
| UI Components | shadcn/ui |
| Validation | Zod |
| Streaming | Server-Sent Events |
| Testing | Vitest |
| Documentation | VitePress |
| License | MIT |

Không sử dụng LangChain, LangGraph hoặc CrewAI làm phần lõi điều phối Agent.

Cho phép sử dụng các thư viện chuyên dụng để đọc tài liệu, xử lý SQLite, vector search và kết nối AI Model.

## 5. Yêu cầu phi chức năng

- Hỗ trợ Windows, Linux và macOS.
- Không bắt buộc Docker.
- Không bắt buộc GPU.
- Không bắt buộc database server riêng.
- Không bắt buộc đăng ký tài khoản.
- Không thu thập telemetry mặc định.
- Không phụ thuộc dịch vụ cloud.
- Có khả năng chạy với RAM 8 GB ở chế độ nhẹ.
- Khuyến nghị RAM 16 GB cho chế độ tiêu chuẩn.
- Hỗ trợ dừng quá trình AI đang xử lý.
- Hỗ trợ streaming câu trả lời.
- Có cơ chế timeout và giới hạn tài nguyên.
- Không để Agent thực thi shell command tùy ý.
- API mặc định chỉ lắng nghe localhost.

## 6. Kiến trúc hệ thống

Hệ thống chia thành các layer độc lập:

### Presentation Layer

- Web Playground.
- CLI.
- Developer SDK.

### Application Layer

- REST API.
- Session Service.
- Knowledge Service.
- Agent Service.
- Configuration Service.

### Core Layer

- Agent Runtime.
- Agent Engine.
- Agent Lifecycle.
- Context Builder.
- Domain Guard.
- Evidence Validator.
- Citation Engine.
- Event Manager.

### Knowledge Layer

- Document Loader.
- Document Parser.
- Text Normalizer.
- Chunking Engine.
- Embedding Engine.
- Indexing Engine.
- Retrieval Engine.
- Reranking Engine.

### Infrastructure Layer

- Ollama Provider.
- SQLite Storage.
- Vector Store.
- Full-text Search.
- Local File Storage.
- Logging.

Core Layer không phụ thuộc trực tiếp vào frontend, HTTP framework hoặc một nhà cung cấp LLM cụ thể.

## 7. Nghiệp vụ quản lý AI Model

Mã chức năng: MODEL-001.

Hệ thống cho phép:

- Kiểm tra Ollama đã được cài đặt và đang hoạt động hay chưa.
- Kiểm tra kết nối đến Ollama.
- Hiển thị danh sách model đã tải.
- Lựa chọn chat model.
- Lựa chọn embedding model.
- Kiểm tra thông tin model.
- Cấu hình context length.
- Cấu hình temperature.
- Cấu hình max output tokens.
- Cấu hình timeout.
- Kiểm tra trạng thái model.

Nếu Ollama chưa hoạt động, hiển thị hướng dẫn cài đặt và khởi động.

Nếu model chưa được tải, hiển thị hướng dẫn tải hoặc cho phép người dùng xác nhận tải model.

Không tự động tải model dung lượng lớn khi chưa được người dùng đồng ý.

## 8. Nghiệp vụ quản lý Knowledge Base

Mã chức năng: KB-001.

Knowledge Base là kho kiến thức độc lập.

Người dùng có thể:

- Tạo kho kiến thức.
- Đặt tên và mô tả.
- Chọn ngôn ngữ.
- Chọn lĩnh vực.
- Cập nhật thông tin.
- Xóa kho kiến thức.
- Import tài liệu.
- Export dữ liệu.
- Rebuild index.
- Kiểm tra trạng thái indexing.

Mỗi Knowledge Base phải được cô lập dữ liệu.

Agent thuộc Knowledge Base A không được tự động truy xuất dữ liệu của Knowledge Base B.

## 9. Nghiệp vụ quản lý tài liệu

Mã chức năng: DOC-001.

Hỗ trợ các định dạng:

- TXT.
- Markdown.
- PDF có text layer.
- DOCX.
- JSON.
- CSV.
- HTML.

OCR cho PDF dạng scan được phát triển ở giai đoạn sau.

Thông tin tài liệu bao gồm:

- ID.
- Knowledge Base ID.
- Tên tài liệu.
- Định dạng.
- Kích thước.
- SHA-256 checksum.
- Nội dung đã trích xuất.
- Ngôn ngữ.
- Số lượng chunk.
- Phiên bản tài liệu.
- Trạng thái xử lý.
- Ngày tạo.
- Ngày cập nhật.

Trạng thái xử lý:

- Pending.
- Parsing.
- Chunking.
- Embedding.
- Indexing.
- Ready.
- Failed.

Khi người dùng upload tài liệu:

1. Kiểm tra định dạng và kích thước.
2. Tính checksum.
3. Kiểm tra tài liệu trùng lặp trong cùng Knowledge Base.
4. Lưu tài liệu.
5. Trích xuất nội dung.
6. Chuẩn hóa văn bản.
7. Chia nội dung thành chunk.
8. Tạo embedding nếu chế độ vector search được bật.
9. Lưu chunk vào database.
10. Tạo full-text index và vector index tương ứng.
11. Cập nhật trạng thái Ready.

Nếu xảy ra lỗi, ghi lại nguyên nhân và cho phép retry.

Khi xóa tài liệu, phải xóa toàn bộ chunk, embedding và search index liên quan.

## 10. Nghiệp vụ Chunking Engine

Mã chức năng: KNOW-001.

Chia nội dung tài liệu thành các đoạn nhỏ phục vụ truy xuất kiến thức.

Cấu hình mặc định:

- Chunk size: 512 tokens.
- Chunk overlap: 64 tokens.
- Ưu tiên chia theo heading, paragraph và sentence.
- Không cắt ngang nội dung nếu có thể tránh.
- Cho phép thay đổi cấu hình.

Mỗi chunk phải lưu metadata:

- Document ID.
- Knowledge Base ID.
- Chunk index.
- Nội dung.
- Heading.
- Page number nếu có.
- Vị trí trong tài liệu.
- Token count.
- Embedding model version nếu có.

Khi thay đổi embedding model, phải rebuild vector index tương ứng. Không trộn vector từ các model không tương thích.

## 11. Nghiệp vụ Retrieval Engine

Mã chức năng: KNOW-002.

Hỗ trợ ba phương thức tìm kiếm:

### Keyword Search

Sử dụng SQLite FTS5 và BM25.

Phù hợp với:

- Từ khóa chính xác.
- Mã lỗi.
- Thuật ngữ chuyên ngành.
- Tên hàm.
- Tên class.

### Semantic Search

Sử dụng embedding và vector similarity.

Phù hợp với:

- Câu hỏi ngôn ngữ tự nhiên.
- Tìm kiếm theo ý nghĩa.
- Từ đồng nghĩa.
- Câu hỏi không chứa từ khóa chính xác.

### Hybrid Search

Kết hợp Keyword Search và Semantic Search.

Sử dụng Reciprocal Rank Fusion hoặc phương pháp kết hợp thứ hạng tương đương.

Quy trình mặc định:

1. Nhận câu hỏi.
2. Chuẩn hóa câu hỏi.
3. Tìm kiếm keyword.
4. Tìm kiếm vector nếu được bật.
5. Kết hợp kết quả.
6. Loại bỏ kết quả trùng.
7. Xếp hạng lại.
8. Trả về các chunk liên quan nhất.

Cấu hình mặc định:

- Candidate count: 20.
- Final top K: 5.
- Reranking: tùy chọn.
- Relevance threshold: có thể cấu hình và hiệu chỉnh bằng bộ dữ liệu đánh giá.

Không coi similarity score là xác suất câu trả lời chính xác.

## 12. Nghiệp vụ quản lý Agent

Mã chức năng: AGENT-001.

Người dùng có thể tạo nhiều Agent.

Mỗi Agent có cấu hình riêng:

- ID.
- Tên.
- Mô tả.
- Avatar.
- System instructions.
- Knowledge Base ID.
- Model.
- Language.
- Temperature.
- Context length.
- Max output tokens.
- Max retrieval attempts.
- Strict domain mode.
- Require citations.
- Allow general knowledge.
- Enable conversation memory.
- Enabled tools.

Ví dụ:

Agent: Yii2 Expert.

Lĩnh vực: PHP Yii2 Framework.

Nguồn kiến thức: Yii2 Guide, API Reference và tài liệu dự án.

Nhiệm vụ: Giải thích kiến thức, hướng dẫn sử dụng, phân tích câu hỏi và cung cấp nguồn tham khảo.

Không trả lời các câu hỏi ngoài lĩnh vực khi bật Strict Domain Mode.

## 13. Nghiệp vụ Core Agent Runtime

Mã chức năng: CORE-001.

Core Runtime chịu trách nhiệm điều phối toàn bộ vòng đời xử lý câu hỏi.

Các trạng thái:

- Idle.
- Initializing.
- Analyzing.
- Retrieving.
- Evaluating.
- Generating.
- Validating.
- Completed.
- Failed.
- Cancelled.

Quy trình xử lý:

1. Tiếp nhận câu hỏi.
2. Kiểm tra cấu hình Agent.
3. Khởi tạo execution context.
4. Đọc lịch sử hội thoại cần thiết.
5. Phân tích ý định câu hỏi.
6. Kiểm tra phạm vi lĩnh vực.
7. Xây dựng retrieval query.
8. Truy xuất kho kiến thức.
9. Đánh giá bằng chứng.
10. Nếu thiếu bằng chứng, viết lại câu hỏi và tìm kiếm lại.
11. Nếu đủ bằng chứng, xây dựng prompt.
12. Gọi local LLM.
13. Stream nội dung trả lời.
14. Kiểm tra citation và tính phù hợp với nguồn.
15. Lưu kết quả.
16. Trả về execution metadata.
17. Kết thúc phiên thực thi.

Giới hạn mặc định:

- Max retrieval attempts: 3.
- Max execution time: 120 giây, có thể cấu hình.
- Concurrent execution: 1 trên cấu hình máy yếu.
- Max tool calls: 5.
- Không cho phép vòng lặp vô hạn.

Agent phải hỗ trợ cancellation thông qua AbortSignal.

## 14. Nghiệp vụ Domain Guard

Mã chức năng: CORE-002.

Domain Guard kiểm soát phạm vi kiến thức của Agent.

Phân loại câu hỏi:

- In-domain.
- Out-of-domain.
- Ambiguous.
- Insufficient knowledge.
- Conversational.

Nếu câu hỏi ngoài lĩnh vực, trả về thông báo phù hợp.

Ví dụ:

Agent chuyên Yii2 nhận câu hỏi về dự báo thời tiết.

Kết quả:

"Tôi được cấu hình để hỗ trợ kiến thức về Yii2 Framework. Câu hỏi này nằm ngoài phạm vi kiến thức hiện tại."

Nếu câu hỏi không rõ ràng, Agent yêu cầu người dùng cung cấp thêm thông tin.

Nếu câu hỏi thuộc lĩnh vực nhưng không tìm thấy tài liệu, Agent phải thông báo thiếu dữ liệu.

Không được tự tạo nguồn tài liệu hoặc giả định thông tin không có trong Knowledge Base khi bật Strict Mode.

## 15. Nghiệp vụ Evidence Validation

Mã chức năng: CORE-003.

Trước khi sinh câu trả lời, Agent phải kiểm tra:

- Có tìm thấy tài liệu liên quan hay không.
- Các đoạn tài liệu có đủ thông tin hay không.
- Nguồn tài liệu có thuộc Knowledge Base hiện tại hay không.
- Có mâu thuẫn giữa các nguồn hay không.

Nếu bằng chứng chưa đủ:

- Viết lại truy vấn.
- Tìm kiếm theo từ khóa khác.
- Thử truy xuất bổ sung.
- Dừng khi đạt giới hạn số lần thử.

Sau khi sinh câu trả lời:

- Kiểm tra citation ID có tồn tại.
- Kiểm tra citation thuộc tập tài liệu đã truy xuất.
- Kiểm tra các khẳng định quan trọng có được nguồn hỗ trợ hay không.
- Đánh dấu nội dung chưa xác minh.
- Nếu kiểm chứng thất bại, thử tạo lại hoặc trả về trạng thái không đủ bằng chứng.

Không cam kết loại bỏ hallucination hoàn toàn.

## 16. Nghiệp vụ Citation Engine

Mã chức năng: CORE-004.

Mỗi câu trả lời dựa trên kiến thức phải có nguồn tham khảo.

Nguồn bao gồm:

- Document ID.
- Document name.
- Chunk ID.
- Page number nếu có.
- Heading.
- Đoạn nội dung tham chiếu.

Giao diện hiển thị citation dạng [1], [2], [3].

Khi người dùng nhấn citation, hiển thị nội dung tài liệu tương ứng.

Citation Engine phải xác minh ID nguồn bằng dữ liệu thực tế trong database, không tin tưởng trực tiếp ID do LLM tạo ra.

## 17. Nghiệp vụ Conversation Memory

Mã chức năng: CHAT-001.

Hỗ trợ:

- Tạo cuộc hội thoại.
- Đặt tên cuộc hội thoại.
- Lưu lịch sử tin nhắn.
- Tiếp tục hội thoại.
- Xóa hội thoại.
- Export hội thoại.
- Regenerate câu trả lời.
- Stop generation.

Memory gồm:

- Short-term memory: các tin nhắn gần nhất.
- Conversation summary: tóm tắt hội thoại dài.
- Persistent memory: tùy chọn ở giai đoạn nâng cao.

Giới hạn số lượng tin nhắn và token đưa vào context.

Không đưa toàn bộ lịch sử hội thoại vào prompt một cách không kiểm soát.

Không tự động chuyển nội dung hội thoại thành kiến thức chính thức trong Knowledge Base.

## 18. Nghiệp vụ Domain Pack

Mã chức năng: PACK-001.

Domain Pack là định dạng đóng gói kiến thức chuyên ngành có thể chia sẻ giữa các người dùng.

Cấu trúc:

    domain-pack/
    ├── manifest.json
    ├── instructions.md
    ├── knowledge/
    ├── glossary.json
    ├── policies.json
    └── LICENSE

Manifest bao gồm:

- ID.
- Name.
- Version.
- Description.
- Author.
- License.
- Supported languages.
- Runtime compatibility.
- Knowledge directory.
- Instructions path.
- Default policies.

Hệ thống hỗ trợ:

- Import Domain Pack.
- Export Domain Pack.
- Validate manifest.
- Kiểm tra phiên bản.
- Cài đặt Domain Pack.
- Gỡ cài đặt.
- Rebuild knowledge index.

Domain Pack không được chứa executable script tự động chạy khi import.

Phải kiểm tra path traversal, giới hạn kích thước giải nén và định dạng file.

## 19. Chế độ vận hành

### Lite Mode

Dành cho máy cấu hình thấp.

- Không bắt buộc LLM.
- Không bắt buộc embedding.
- SQLite FTS5.
- Trả về đoạn kiến thức liên quan.
- Hỗ trợ FAQ và câu trả lời trích xuất.

Đây là chế độ tìm kiếm kiến thức, không phải Agent suy luận đầy đủ.

### Standard Mode

Chế độ mặc định.

- Local LLM.
- Keyword Search.
- Vector Search.
- Hybrid Retrieval.
- Citation.
- Conversation Memory.

### Agent Mode

Chế độ nâng cao.

- Agent Loop.
- Query Rewrite.
- Multi-step Retrieval.
- Evidence Validation.
- Tool Calling.
- Answer Validation.

Không triển khai Multi-Agent trong MVP.

## 20. Tool Registry

Mã chức năng: TOOL-001.

Core Runtime hỗ trợ đăng ký các công cụ thông qua interface thống nhất.

Các công cụ mặc định:

- search_knowledge.
- read_document.
- get_document_section.
- search_glossary.
- get_document_metadata.

Mỗi Tool bao gồm:

- Name.
- Description.
- Input schema.
- Output schema.
- Execute handler.
- Timeout.
- Permission.

Chỉ cho phép Agent sử dụng các tool đã đăng ký và được cấp quyền.

Validate toàn bộ input trước khi thực thi.

MVP chỉ hỗ trợ các công cụ đọc dữ liệu.

Không hỗ trợ thực thi terminal, ghi file tùy ý hoặc truy cập Internet mặc định.

## 21. Database Schema

Sử dụng SQLite.

Các bảng chính:

| Table | Mục đích |
|---|---|
| knowledge_bases | Quản lý kho kiến thức |
| documents | Quản lý tài liệu |
| document_chunks | Lưu các đoạn tài liệu |
| chunk_embeddings | Lưu vector embedding |
| chunks_fts | Full-text search index |
| agents | Cấu hình Agent |
| conversations | Phiên hội thoại |
| messages | Tin nhắn |
| citations | Nguồn tham khảo |
| agent_runs | Lịch sử thực thi |
| agent_run_steps | Chi tiết từng bước |
| domain_packs | Domain Pack đã cài |
| indexing_jobs | Tác vụ indexing |
| settings | Cấu hình hệ thống |

Yêu cầu:

- Foreign key constraints.
- Database migrations.
- Transaction khi cập nhật dữ liệu liên quan.
- Index cho các trường truy vấn thường xuyên.
- Cascade delete phù hợp.
- Backup và restore.
- Không lưu nội dung nhạy cảm vào log mặc định.

## 22. REST API

### System

- GET /api/health
- GET /api/system/info
- GET /api/system/settings
- PATCH /api/system/settings

### Models

- GET /api/models
- GET /api/models/status
- POST /api/models/test
- POST /api/models/pull

### Knowledge Bases

- GET /api/knowledge-bases
- POST /api/knowledge-bases
- GET /api/knowledge-bases/:id
- PATCH /api/knowledge-bases/:id
- DELETE /api/knowledge-bases/:id

### Documents

- GET /api/knowledge-bases/:id/documents
- POST /api/knowledge-bases/:id/documents
- GET /api/documents/:id
- DELETE /api/documents/:id
- POST /api/documents/:id/reindex
- GET /api/documents/:id/chunks

### Agents

- GET /api/agents
- POST /api/agents
- GET /api/agents/:id
- PATCH /api/agents/:id
- DELETE /api/agents/:id
- POST /api/agents/:id/ask
- POST /api/agents/:id/stream

### Conversations

- GET /api/conversations
- POST /api/conversations
- GET /api/conversations/:id
- GET /api/conversations/:id/messages
- DELETE /api/conversations/:id

### Runtime

- GET /api/runs
- GET /api/runs/:id
- GET /api/runs/:id/steps
- POST /api/runs/:id/cancel

### Domain Packs

- GET /api/domain-packs
- POST /api/domain-packs/import
- GET /api/domain-packs/:id/export
- DELETE /api/domain-packs/:id

Toàn bộ API phải có validation, error response thống nhất và tài liệu OpenAPI.

## 23. Web Playground

Thiết kế giao diện hiện đại, tối giản, hỗ trợ Dark Mode và Light Mode.

Các màn hình:

### Dashboard

- Trạng thái Ollama.
- Model đang sử dụng.
- Số lượng Agent.
- Số lượng Knowledge Base.
- Số lượng tài liệu.
- RAM usage.
- Runtime status.

### Chat

- Chọn Agent.
- Nhập câu hỏi.
- Streaming response.
- Markdown rendering.
- Code highlighting.
- Citation preview.
- Stop generation.
- Regenerate.
- Copy answer.
- Conversation history.

### Knowledge Base

- Danh sách kho kiến thức.
- Upload tài liệu.
- Document preview.
- Indexing progress.
- Chunk preview.
- Search playground.
- Reindex.
- Delete.

### Agent Builder

- Tạo Agent.
- Chọn Knowledge Base.
- Cấu hình model.
- System instructions.
- Strict Domain Mode.
- Citation settings.
- Retrieval settings.
- Tool permissions.

### Runtime Inspector

- Execution ID.
- Execution status.
- Retrieval query.
- Retrieved chunks.
- Tool calls.
- Token usage nếu provider hỗ trợ.
- Execution duration.
- Error information.

Chỉ hiển thị các sự kiện thực thi và dữ liệu truy xuất quan sát được, không yêu cầu hoặc hiển thị private chain-of-thought của model.

### Settings

- Ollama URL.
- Chat model.
- Embedding model.
- Context length.
- Storage path.
- Runtime limits.
- Theme.
- Language.
- Backup.

### About

- Project information.
- MIT License.
- GitHub Repository.
- Documentation.
- Donate.
- Contributors.

## 24. Cấu trúc source code

    local-knowledge-agent/
    ├── packages/
    │   ├── core/
    │   ├── providers/
    │   ├── knowledge/
    │   ├── retrieval/
    │   ├── storage/
    │   ├── domain/
    │   ├── memory/
    │   ├── citations/
    │   ├── validation/
    │   ├── tools/
    │   ├── sdk/
    │   ├── cli/
    │   └── shared/
    ├── apps/
    │   ├── server/
    │   ├── web/
    │   └── docs/
    ├── domain-packs/
    │   └── example/
    ├── examples/
    ├── tests/
    ├── scripts/
    ├── .github/
    │   ├── workflows/
    │   └── FUNDING.yml
    ├── .env.example
    ├── pnpm-workspace.yaml
    ├── package.json
    ├── tsconfig.json
    ├── CONTRIBUTING.md
    ├── SECURITY.md
    ├── CHANGELOG.md
    ├── LICENSE
    └── README.md

Mỗi package có public interface rõ ràng.

Không tạo circular dependencies giữa các package.

## 25. Developer SDK

Thiết kế SDK cho phép nhà phát triển thực hiện các nghiệp vụ:

- Khởi tạo Runtime.
- Đăng ký Model Provider.
- Tạo Knowledge Base.
- Import tài liệu.
- Tạo Agent.
- Gửi câu hỏi.
- Stream câu trả lời.
- Đăng ký custom tool.
- Import Domain Pack.
- Subscribe runtime events.
- Hủy execution.

SDK không phụ thuộc Web UI.

Cho phép sử dụng trực tiếp trong ứng dụng Node.js mà không bắt buộc khởi động HTTP server.

## 26. Bảo mật

- Bind API vào 127.0.0.1 mặc định.
- Validate request origin.
- Cấu hình CORS giới hạn.
- Kiểm tra kích thước file upload.
- Ngăn path traversal.
- Không thực thi nội dung trong tài liệu.
- Không cho tài liệu ghi đè system instructions.
- Xem nội dung truy xuất là dữ liệu không đáng tin cậy.
- Có biện pháp giảm thiểu prompt injection.
- Sanitize HTML và Markdown trước khi hiển thị.
- Không tự động gọi external API.
- Không gửi dữ liệu ra Internet mặc định.
- Không thực thi tool ngoài danh sách cho phép.
- Không lưu secret vào source code.
- Nếu mở API ra mạng LAN, phải có authentication và cơ chế bảo vệ phù hợp.

## 27. Tối ưu hiệu năng

- Lazy loading model.
- Batch embedding.
- Embedding cache.
- Query cache theo Knowledge Base và phiên bản index.
- Incremental indexing.
- Background indexing queue.
- Giới hạn concurrent requests.
- Giới hạn context window.
- Giới hạn retrieval attempts.
- Giải phóng model không sử dụng nếu provider hỗ trợ.
- Hỗ trợ cancellation.
- Không load toàn bộ tài liệu vào RAM.
- Không yêu cầu Redis hoặc message broker trong MVP.

## 28. Kiểm thử

### Unit Test

- Chunking Engine.
- Domain Guard.
- Retrieval Ranking.
- Citation Validation.
- Tool Validation.
- Agent Lifecycle.
- Domain Pack Validation.

### Integration Test

- Ollama Provider.
- SQLite Storage.
- Document Indexing.
- Hybrid Search.
- Agent Execution.
- REST API.
- Cancellation.

### End-to-End Test

- Tạo Knowledge Base.
- Upload tài liệu.
- Index tài liệu.
- Tạo Agent.
- Đặt câu hỏi.
- Nhận câu trả lời.
- Kiểm tra citation.
- Xóa tài liệu.
- Kiểm tra dữ liệu không còn được truy xuất.

### AI Evaluation

Xây dựng bộ câu hỏi có đáp án và nguồn tham chiếu xác định trước.

Đánh giá:

- Retrieval Recall@K.
- Answer correctness.
- Citation correctness.
- Groundedness.
- Out-of-domain rejection.
- Insufficient evidence handling.
- Response latency.
- Peak RAM usage.

Không sử dụng một confidence score do LLM tự sinh làm thước đo duy nhất.

## 29. Tiêu chí nghiệm thu MVP

- Khởi động Runtime thành công.
- Kết nối được Ollama local.
- Tạo được Knowledge Base.
- Import được TXT và Markdown.
- Tạo được full-text index.
- Hỗ trợ embedding và vector search trong Standard Mode.
- Tạo được Agent riêng.
- Hỏi đáp dựa trên tài liệu.
- Trả về citation có thể kiểm tra.
- Không truy xuất nhầm Knowledge Base.
- Thông báo khi thiếu kiến thức.
- Từ chối câu hỏi ngoài lĩnh vực khi bật Strict Mode.
- Lưu lịch sử hội thoại.
- Stream câu trả lời.
- Hủy quá trình xử lý.
- Hiển thị lỗi khi Ollama không hoạt động.
- Chạy offline sau khi cài đặt đầy đủ.
- Có README hướng dẫn cài đặt.
- Có automated tests cho các nghiệp vụ quan trọng.
- Không có tính năng yêu cầu thanh toán.

Mục tiêu tài nguyên: chạy được Lite Mode trên máy RAM 8 GB và Standard Mode trên máy RAM 16 GB. Phải benchmark thực tế trước khi công bố cấu hình tối thiểu chính thức.

## 30. Lộ trình triển khai

### Phase 1 — Core MVP

- Khởi tạo Monorepo.
- Core Runtime interfaces.
- Ollama Provider.
- SQLite Storage.
- TXT và Markdown Loader.
- Chunking Engine.
- FTS5 Retrieval.
- Basic RAG.
- Citation Engine.
- CLI.
- Unit tests.

### Phase 2 — Knowledge Engine

- Embedding Provider.
- Vector Search.
- Hybrid Search.
- PDF và DOCX Loader.
- Incremental Indexing.
- Indexing Jobs.

### Phase 3 — Agent Intelligence

- Domain Guard.
- Query Rewrite.
- Agent Loop.
- Evidence Validation.
- Tool Registry.
- Conversation Memory.
- Runtime Events.

### Phase 4 — Web Application

- REST API.
- Dashboard.
- Chat UI.
- Knowledge Base Management.
- Agent Builder.
- Runtime Inspector.
- Settings.

### Phase 5 — Open Source Release

- Developer SDK.
- Domain Pack System.
- Import/Export.
- Documentation.
- Example projects.
- GitHub Actions.
- npm packages.
- MIT License.
- GitHub Funding.

## 31. Chỉ dẫn triển khai dành cho Coding Agent

Bạn là Senior Software Architect và Senior TypeScript Developer.

Hãy triển khai dự án theo đặc tả trên.

Yêu cầu:

- Đọc toàn bộ đặc tả trước khi viết code.
- Chia công việc thành từng phase.
- Tạo IMPLEMENTATION_PLAN.md.
- Tạo ARCHITECTURE.md.
- Tạo TASKS.md để theo dõi tiến độ.
- Xác định dependency và kiểm tra khả năng tương thích.
- Ưu tiên kiến trúc đơn giản, dễ bảo trì.
- Sử dụng TypeScript strict mode.
- Không sử dụng any nếu không có lý do rõ ràng.
- Tách interface và implementation.
- Sử dụng dependency injection phù hợp.
- Không hardcode đường dẫn hoặc cấu hình model.
- Không tạo abstraction không cần thiết.
- Không sử dụng dữ liệu giả thay cho nghiệp vụ đã yêu cầu.
- Không bỏ qua lỗi build hoặc test.
- Không tự ý thêm dịch vụ cloud.
- Không yêu cầu API Key.
- Không triển khai tất cả phase trong một lần.
- Sau mỗi phase, chạy lint, typecheck, test và build.
- Cập nhật tài liệu và tiến độ.
- Ghi rõ những chức năng chưa hoàn thành.
- Chỉ đánh dấu hoàn thành khi có kết quả kiểm thử phù hợp.

Bắt đầu triển khai Phase 1.

Mục tiêu đầu tiên là tạo một Runtime có thể nhận câu hỏi, tìm kiếm kiến thức trong tài liệu Markdown hoặc TXT, gọi Ollama local và trả về câu trả lời kèm citation thông qua CLI.

Sau khi Phase 1 hoạt động ổn định mới chuyển sang các phase tiếp theo.
