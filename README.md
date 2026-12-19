# DocQA — AI Document Q&A (RAG)

Upload PDFs, Markdown or plain-text files and ask questions. Every answer is grounded in your documents and cites the exact source passages.

> Live demo: _add your Vercel URL here after deploying_

## Features

- **Multi-file ingestion** — PDF (via `unpdf`), Markdown, TXT, CSV, JSON, HTML
- **Section-aware chunking** — Markdown headings create section boundaries; each chunk keeps its heading, with overlap for context. CJK text uses a smaller chunk size
- **BM25 retrieval** — fast keyword retrieval in the browser, supports English and Chinese (bigrams), zero embedding cost
- **Bilingual UI** — one-click EN / 中文 toggle with matching sample documents
- **Cited answers** — the LLM is prompted to use only the retrieved excerpts and cite them with `[1]`, `[2]`
- **Demo mode** — works without an API key: returns the best matching passage so the deployed demo is testable by anyone
- **Bring your own LLM** — any OpenAI-compatible endpoint (OpenAI, DeepSeek, OpenRouter, Groq, …)
- **Stateless** — documents stay in browser memory; the server never stores uploads

## Architecture

```
Browser                          Server (Next.js route handlers)
────────                         ────────────────────────────────
Upload files  ──POST /api/ingest──▶  parse PDF/text → section-aware chunking (overlap 120)
Index chunks in memory
Ask question
  └─ BM25 retrieve top 4 chunks
  ──POST /api/ask {question, context}──▶  build grounded prompt → LLM chat completions
Render answer + source excerpts ◀──────  {answer, mode}
```

## Quick start

```bash
npm install
cp .env.example .env.local   # optional — omit LLM_API_KEY to run in demo mode
npm run dev
```

Open http://localhost:3000, click **Try with sample document**, and ask *"How much does the Team plan cost?"*.

### Environment variables

| Variable | Required | Default | Notes |
| --- | --- | --- | --- |
| `LLM_API_KEY` | No | — | Omit to run in demo mode |
| `LLM_BASE_URL` | No | `https://api.openai.com/v1` | Any OpenAI-compatible base URL |
| `LLM_MODEL` | No | `gpt-4o-mini` | Model name for the endpoint |

Example for DeepSeek:

```env
LLM_API_KEY=sk-...
LLM_BASE_URL=https://api.deepseek.com/v1
LLM_MODEL=deepseek-chat
```

## Deploy to Vercel

```bash
npx vercel
```

Add `LLM_API_KEY` (and optionally `LLM_BASE_URL`, `LLM_MODEL`) in the Vercel project settings. No database or other services needed.

## Project structure

```
app/
  page.js              Chat + upload UI (client component)
  layout.js
  globals.css
  api/ingest/route.js  File parsing + chunking
  api/ask/route.js     Retrieval-augmented prompt + LLM call
lib/
  chunk.js             Paragraph/sentence-aware chunker with overlap
  bm25.js              BM25 scoring + EN/ZH tokenizer
public/sample.md       Sample handbook (English) for the one-click demo
public/sample-zh.md    Sample handbook (中文) for the one-click demo
```

## Roadmap

- [ ] Streaming responses (SSE)
- [ ] Embedding-based retrieval option (hybrid search)
- [ ] Conversation history passed to the model for follow-up questions
- [ ] PDF page numbers in citations
- [ ] Export chat + sources to Markdown
