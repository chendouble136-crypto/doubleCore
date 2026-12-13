const fs = require("fs");
const formidable = require("formidable");

function fieldValue(fields, name) {
  const value = fields?.[name];
  if (Array.isArray(value)) return value[0];
  return value;
}

function readUpload(req) {
  const form = formidable({
    maxFileSize: 20 * 1024 * 1024,
    multiples: false,
  });
  return new Promise((resolve, reject) => {
    form.parse(req, (error, fields, files) => {
      if (error) {
        reject(error);
        return;
      }
      const uploaded = files?.file;
      const file = Array.isArray(uploaded) ? uploaded[0] : uploaded;
      if (!file?.filepath) {
        reject(new Error("请选择文件"));
        return;
      }
      resolve({
        fileName: file.originalFilename || file.newFilename,
        buffer: fs.readFileSync(file.filepath),
        department: fieldValue(fields, "department") || "default",
      });
    });
  });
}

module.exports = (app) => {
  const BaseController = require("../base")(app);
  return class RAGController extends BaseController {
    async listDocuments(ctx) {
      try {
        const result = await app.services.ai.rag.listDocuments();
        this.success(ctx, result);
      } catch (error) {
        this.fail(ctx, error.message || "[RAGController] list documents error");
      }
    }

    async uploadDocument(ctx) {
      try {
        const upload = await readUpload(ctx.req);
        const result = await app.services.ai.rag.ingestUpload(upload);
        this.success(ctx, result);
      } catch (error) {
        this.fail(ctx, error.message || "[RAGController] upload error");
      }
    }

    async deleteDocument(ctx) {
      try {
        const result = await app.services.ai.rag.deleteDocument(ctx.params.docId);
        this.success(ctx, result);
      } catch (error) {
        this.fail(ctx, error.message || "[RAGController] delete document error");
      }
    }

    async deleteChunk(ctx) {
      try {
        const result = await app.services.ai.rag.deleteChunk(ctx.params.id);
        this.success(ctx, result);
      } catch (error) {
        this.fail(ctx, error.message || "[RAGController] delete chunk error");
      }
    }

    async ingest(ctx) {
      const { department = "default" } = ctx.request.body || {};
      try {
        const result = await app.services.ai.rag.ingest({ department });
        this.success(ctx, result);
      } catch (error) {
        this.fail(ctx, "[RAGController] ingest error");
      }
    }
    async search(ctx) {
      const { input, department = "default", topK } = ctx.request.body;
      try {
        const result = await app.services.ai.rag.search({
          input,
          department,
          topK,
        });
        this.success(ctx, result);
      } catch (error) {
        this.fail(ctx, "[RAGController] search error");
      }
    }
  };
};
