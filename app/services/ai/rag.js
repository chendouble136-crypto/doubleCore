const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { PDFParse } = require("pdf-parse");
const mammoth = require("mammoth");
const cheerio = require("cheerio");
const { RecursiveCharacterTextSplitter } = require("@langchain/textsplitters");
const { QdrantClient } = require("@qdrant/js-client-rest");

const SUPPORTED_EXTENSIONS = new Set([
  ".pdf",
  ".docx",
  ".html",
  ".htm",
  ".txt",
  ".md",
]);

const DENSE_VECTOR = "dense";
const SPARSE_VECTOR = "sparse";
// 融合前每路多取一些候选。只取 topK 时，词能命中但向量排名靠后的块会进不了结果。
const CANDIDATE_LIMIT = 40;
const segmenter = new Intl.Segmenter("zh", { granularity: "word" });

// 稀疏检索用的词。分词负责「项目」「用途」这类词；中文二字再补一层，是因为分词会把「路由」拆成「路」「由」。
function termTokens(text) {
  const source = String(text || "").toLowerCase();
  const tokens = [];
  for (const part of segmenter.segment(source)) {
    if (!part.isWordLike) continue;
    const token = part.segment.trim();
    if (token.length >= 2) tokens.push(token);
  }
  for (const run of source.match(/[\u4e00-\u9fff]+/g) || []) {
    for (let i = 0; i < run.length - 1; i += 1) {
      tokens.push(run.slice(i, i + 2));
    }
  }
  return [...new Set(tokens)];
}

// 词到稀疏向量下标。同一词必须得到稳定下标，Qdrant 才能把查询和文档对齐。
function tokenIndex(token) {
  let hash = 2166136261;
  for (const char of token) {
    hash ^= char.codePointAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

// 词频向量。集合开了 idf 后，Qdrant 会用词频算出稀疏权重，用来匹配查询词是否出现。
function sparseVector(text) {
  const counts = new Map();
  for (const token of termTokens(text)) {
    const index = tokenIndex(token);
    counts.set(index, (counts.get(index) || 0) + 1);
  }
  const indices = [...counts.keys()].sort((a, b) => a - b);
  return {
    indices,
    values: indices.map((index) => counts.get(index)),
  };
}

// 哈希的是抽出的正文。同一 docId 再次灌入时，正文没变就不必重新嵌入。
function contentHash(text) {
  return crypto.createHash("sha256").update(String(text || ""), "utf8").digest("hex");
}

// 编号跟文件走，不跟请求体走。一次灌入多份文件时，请求里的一个 docId 会让后一份删掉前一份。
function resolveDocId(text, fileName) {
  const matched = String(text || "").match(/(?:^|\n)docId:\s*(\S+)/);
  if (matched) return matched[1];
  return path.basename(fileName, path.extname(fileName));
}

// 按 ## 切成独立的节，避免菜单和首页说明被 200 字硬切拼进同一块。
function splitByMarkdownHeading(text) {
  const lines = String(text || "")
    .replace(/\r\n/g, "\n")
    .split("\n");
  const sections = [];
  let current = [];
  const flush = () => {
    const section = current.join("\n").trim();
    if (section) sections.push(section);
    current = [];
  };
  for (const line of lines) {
    if (/^##\s+\S/.test(line) && current.some((item) => item.trim())) {
      flush();
    }
    current.push(line);
  }
  flush();
  return sections;
}

module.exports = (app) => {
  return class RAGService {
    constructor() {
      const { url: qdrantUrl, collection } = app.config.ai.store.qdrant;
      this.qdrant = new QdrantClient({ url: qdrantUrl });
      this.collection = collection;
    }
    async ingest({ department = "default" } = {}) {
      const fixturesDir = this.fixturesDir();
      const files = this.listFixtureFiles();

      await this.ensureCollection();
      const documents = [];
      // 目录里每份文档单独编号。重复灌库时按这个编号先删后写，避免每次生成新的随机 id。
      for (const file of files) {
        const written = await this.writeDocument({
          fixturesDir,
          file,
          department,
        });
        documents.push(written);
      }
      return { documents };
    }

    // 灌前端上传的那一个文件，不从 fixtures 目录读取。
    async ingestUpload({ fileName, buffer, department = "default" }) {
      const name = path.basename(String(fileName || ""));
      const ext = path.extname(name).toLowerCase();
      if (!name || !SUPPORTED_EXTENSIONS.has(ext)) {
        throw new Error(`不支持的文件类型: ${ext || name || "未命名文件"}`);
      }
      if (!buffer || !buffer.length) {
        throw new Error("上传文件是空的");
      }
      await this.ensureCollection();
      return this.writeDocument({ file: name, buffer, department });
    }

    async listDocuments() {
      const points = [];
      let offset;
      do {
        const page = await this.qdrant.scroll(this.collection.name, {
          limit: 100,
          offset,
          with_payload: true,
          with_vector: false,
        });
        points.push(...(page.points || []));
        offset = page.next_page_offset;
      } while (offset);

      const groups = new Map();
      for (const point of points) {
        const docId = point.payload?.doc_id || "";
        if (!groups.has(docId)) groups.set(docId, []);
        groups.get(docId).push(point);
      }

      const documents = [...groups.entries()]
        .map(([docId, items]) => {
          const chunks = items
            .slice()
            .sort(
              (a, b) =>
                (a.payload?.chunk_index ?? 0) - (b.payload?.chunk_index ?? 0),
            )
            .map((point) => ({
              id: point.id,
              chunkIndex: point.payload?.chunk_index,
              chunkKey: point.payload?.chunk_key,
              content: point.payload?.content,
              source: point.payload?.source,
              department: point.payload?.department,
            }));
          return {
            docId,
            source: chunks[0]?.source || "",
            department: chunks[0]?.department || "",
            chunkCount: chunks.length,
            chunks,
          };
        })
        .sort((a, b) => a.docId.localeCompare(b.docId));

      return { documents, fixtures: this.listFixtureFiles() };
    }

    async deleteChunk(pointId) {
      const id = String(pointId || "");
      if (
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          id,
        )
      ) {
        throw new Error("chunk id 必须是 UUID");
      }
      const found = await this.qdrant.retrieve(this.collection.name, {
        ids: [id],
        with_payload: ["doc_id", "chunk_index", "chunk_key"],
        with_vector: false,
      });
      const point = found?.[0];
      if (!point) {
        throw new Error("chunk 不存在");
      }
      await this.qdrant.delete(this.collection.name, {
        wait: true,
        points: [id],
      });
      return {
        id,
        docId: point.payload?.doc_id,
        chunkIndex: point.payload?.chunk_index,
        chunkKey: point.payload?.chunk_key,
      };
    }

    async search({ input, department, topK }) {
      const requested = Number(topK);
      const limit =
        Number.isFinite(requested) && requested > 0
          ? requested
          : Number(app.config.ai.rag.topK) || 5;
      const tokens = termTokens(input);
      const [vector] = await this.embedTexts([input]);
      const sparse = sparseVector(input);
      // 先各召回一批再融合。直接把 topK 交给 Qdrant，词匹配的块可能排在稠密结果之外。
      const candidateLimit = Math.max(limit, CANDIDATE_LIMIT);
      const filter = department
        ? { must: [{ key: "department", match: { value: department } }] }
        : undefined;
      const prefetch = [
        {
          query: vector,
          using: DENSE_VECTOR,
          limit: candidateLimit,
          ...(filter ? { filter } : {}),
        },
      ];
      if (sparse.indices.length) {
        prefetch.push({
          query: sparse,
          using: SPARSE_VECTOR,
          limit: candidateLimit,
          ...(filter ? { filter } : {}),
        });
      }
      // 稠密看语义，稀疏看词。RRF 按两边的排名合成顺序，分数不再是余弦相似度。
      const hits = await this.qdrant.query(this.collection.name, {
        prefetch,
        query: { fusion: "rrf" },
        limit: candidateLimit,
        with_payload: true,
        ...(filter ? { filter } : {}),
      });
      // 没有共同词的块丢掉。集合很小时，稠密近邻仍会把无关片段排进融合结果。
      const tokenSet = new Set(tokens);
      const matched = tokens.length
        ? (hits?.points || []).filter((hit) =>
            termTokens(hit.payload?.content).some((token) =>
              tokenSet.has(token),
            ),
          )
        : hits?.points || [];
      // RRF 只表示两路排名。先重排过滤后的候选，再留 topK，避免相关块排在第 6 名以后被截掉。
      return this.rerankHits(input, matched, limit);
    }

    // 千问重排看的是「这句查询 + 每一段正文」，分数是这次请求内的相关度，不再沿用 RRF。
    async rerankHits(query, hits, limit) {
      if (!hits.length) return [];
      const modelConfig = app.config.ai.embedding?.models?.rerank;
      if (!modelConfig?.baseURL || !modelConfig?.model) {
        throw new Error("未配置重排模型");
      }
      const documents = hits.map((hit) => hit.payload?.content || "");
      let json;
      try {
        const res = await fetch(modelConfig.baseURL, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${modelConfig.apiKey}`,
          },
          body: JSON.stringify({
            model: modelConfig.model,
            input: { query, documents },
            parameters: { top_n: limit },
          }),
        });
        json = await res.json();
        const results = json?.output?.results;
        if (!res.ok || !Array.isArray(results)) {
          const detail =
            json?.message || json?.error?.message || `HTTP ${res.status}`;
          throw new Error(`文本重排失败: ${detail}`);
        }
        return results
          .map((item) => {
            const hit = hits[item.index];
            if (!hit?.payload) return null;
            return {
              score: item.relevance_score,
              content: hit.payload.content,
              source: hit.payload.source,
              docId: hit.payload.doc_id,
            };
          })
          .filter(Boolean);
      } catch (error) {
        console.error("api进行文本重排时失败！！！", error.message);
        throw error;
      }
    }
    //解析文件读取为text
    async loadDocument(filePath, buffer = fs.readFileSync(filePath)) {
      const ext = path.extname(filePath).toLowerCase();
      if (ext === ".pdf") {
        const parser = new PDFParse({ data: buffer });
        const result = await parser.getText();
        return result.text;
      }
      if (ext === ".docx") {
        const { value } = await mammoth.extractRawText({ buffer });
        return value;
      }
      if (ext === ".html" || ext === ".htm") {
        const $ = cheerio.load(buffer.toString("utf8"));
        $("script, style, nav, footer").remove();
        return $("body").text().replace(/\s+/g, " ").trim();
      }
      if ([".txt", ".md"].includes(ext)) {
        return buffer.toString("utf8");
      }
      throw new Error(`Unsupported file type: ${ext}`);
    }

    //按 Markdown 二级标题切块；单节超过 chunk.size 时再按长度拆
    async splitDocument(text, metadata = {}) {
      const chunkSize = app.config.ai.rag.chunk.size;
      const chunkOverlap = app.config.ai.rag.chunk.overlap;
      const sections = splitByMarkdownHeading(text);
      const contents = [];
      for (const section of sections) {
        if (section.length <= chunkSize) {
          contents.push(section);
          continue;
        }
        const splitter = new RecursiveCharacterTextSplitter({
          chunkSize,
          chunkOverlap,
          separators: ["\n\n", "\n", "。", " ", ""],
        });
        const docs = await splitter.createDocuments([section]);
        contents.push(...docs.map((doc) => doc.pageContent));
      }
      return contents.map((content, index) => ({
        content,
        metadata: { ...metadata, chunkIndex: index },
      }));
    }

    // 通过 API 做文本嵌入。接口单次最多 20 条，超出会返回 400 且没有 data，直接 map 会变成 500。
    async embedTexts(texts) {
      const { default: model } = app.config.ai.embedding;
      const modelConfig = app.config.ai.embedding.models[model];
      const batchSize = 20;
      const vectors = [];
      for (let start = 0; start < texts.length; start += batchSize) {
        const batch = texts.slice(start, start + batchSize);
        let json;
        try {
          const res = await fetch(`${modelConfig.baseURL}/embeddings`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${modelConfig.apiKey}`,
            },
            body: JSON.stringify({ model: modelConfig.model, input: batch }),
          });
          json = await res.json();
          if (!res.ok || !Array.isArray(json.data)) {
            const detail =
              json?.error?.message || json?.message || `HTTP ${res.status}`;
            throw new Error(`文本嵌入失败: ${detail}`);
          }
        } catch (error) {
          console.error("api进行文本嵌入时失败！！！", error.message);
          throw error;
        }
        vectors.push(...json.data.map((item) => item.embedding));
      }
      return vectors;
    }

    async ensureCollection() {
      const { exists } = await this.qdrant.collectionExists(
        this.collection.name,
      );
      if (exists) {
        const info = await this.qdrant.getCollection(this.collection.name);
        const vectors = info.config?.params?.vectors;
        const sparse = info.config?.params?.sparse_vectors;
        // 旧集合只有一条无名稠密向量，补不上稀疏通道，只能删掉重建。
        if (vectors?.dense && sparse?.sparse) return;
        await this.qdrant.deleteCollection(this.collection.name);
      }

      await this.qdrant.createCollection(this.collection.name, {
        vectors: {
          [DENSE_VECTOR]: {
            size: this.collection.vectors.size,
            distance: this.collection.vectors.distance,
          },
        },
        sparse_vectors: {
          [SPARSE_VECTOR]: { modifier: "idf" },
        },
      });
      // 增量删除靠 payload 过滤，先给 doc_id 建索引
      await this.qdrant.createPayloadIndex(this.collection.name, {
        field_name: "doc_id",
        field_schema: "keyword",
      });
    }

    async upsertChunks(docId, chunks, vectors, sparseVectors) {
      await this.qdrant.upsert(this.collection.name, {
        wait: true,
        points: chunks.map((chunk, i) => ({
          id: crypto.randomUUID(), // Qdrant point id 需为 UUID 或整数
          vector: {
            // dense 是嵌入，sparse 是词频；查询时分别走语义和关键词。
            [DENSE_VECTOR]: vectors[i],
            [SPARSE_VECTOR]: sparseVectors[i],
          },
          payload: {
            doc_id: docId,
            chunk_key: `${docId}_${i}`,
            chunk_index: i,
            content: chunk.content,
            content_hash: chunk.metadata.contentHash,
            source: chunk.metadata.source,
            department: chunk.metadata.department || "default",
          },
        })),
      });
    }

    fixturesDir() {
      return path.resolve(
        app.baseDir,
        app.config.ai.store.qdrant.fixturesPath || "./data/fixtures",
      );
    }

    listFixtureFiles() {
      const fixturesDir = this.fixturesDir();
      if (!fs.existsSync(fixturesDir)) return [];
      return fs
        .readdirSync(fixturesDir, { withFileTypes: true })
        .filter(
          (entry) =>
            entry.isFile() &&
            SUPPORTED_EXTENSIONS.has(path.extname(entry.name).toLowerCase()),
        )
        .map((entry) => entry.name)
        .sort();
    }

    // 同一 docId 先删后写。正文哈希与库里一致时跳过，避免没改内容也重新嵌入。
    async writeDocument({ fixturesDir, file, buffer, department = "default" }) {
      const data = buffer || fs.readFileSync(path.join(fixturesDir, file));
      const texts = await this.loadDocument(file, data);
      const docId = resolveDocId(texts, file);
      const hash = contentHash(texts);
      const unchanged = await this.findUnchangedDocument(docId, hash);
      if (unchanged) {
        return {
          docId,
          source: file,
          chunks: unchanged,
          skipped: true,
        };
      }
      const chunks = await this.splitDocument(texts, {
        source: file,
        docId,
        department: department || "default",
        contentHash: hash,
      });
      const vectors = await this.embedTexts(
        chunks.map((chunk) => chunk.content),
      );
      const sparseVectors = chunks.map((chunk) => sparseVector(chunk.content));
      await this.removeDocumentPoints(docId);
      await this.upsertChunks(docId, chunks, vectors, sparseVectors);
      return {
        docId,
        source: file,
        chunks: chunks.length,
        skipped: false,
      };
    }

    // 只认该文档上一次写入的正文哈希。旧数据没有这个字段时返回空，下一次灌入仍会嵌入。
    async findUnchangedDocument(docId, hash) {
      const found = await this.qdrant.scroll(this.collection.name, {
        limit: 1,
        with_payload: ["content_hash"],
        with_vector: false,
        filter: {
          must: [
            { key: "doc_id", match: { value: docId } },
            { key: "content_hash", match: { value: hash } },
          ],
        },
      });
      if (!found.points?.length) return 0;
      const counted = await this.qdrant.count(this.collection.name, {
        exact: true,
        filter: { must: [{ key: "doc_id", match: { value: docId } }] },
      });
      return counted?.count || 0;
    }

    async deleteDocument(docId) {
      const id = String(docId || "");
      if (!id) {
        throw new Error("docId 不能为空");
      }
      const counted = await this.qdrant.count(this.collection.name, {
        exact: true,
        filter: { must: [{ key: "doc_id", match: { value: id } }] },
      });
      const deleted = counted?.count || 0;
      if (!deleted) {
        throw new Error("文档不存在");
      }
      await this.removeDocumentPoints(id);
      return { docId: id, deleted };
    }

    async removeDocumentPoints(docId) {
      await this.qdrant.delete(this.collection.name, {
        wait: true,
        filter: { must: [{ key: "doc_id", match: { value: docId } }] },
      });
    }
  };
};
