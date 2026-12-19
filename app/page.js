'use client';

import { useCallback, useRef, useState } from 'react';
import { retrieve } from '../lib/bm25';

const I18N = {
  en: {
    subtitle: 'Upload documents · Ask questions · Get cited answers',
    clearAll: 'Clear all',
    docs: 'Documents',
    processing: 'Processing…',
    dropTitle: 'Drop files here',
    dropSub: 'or click to browse · PDF, TXT, MD',
    sampleBtn: 'Try with sample document',
    docEmpty: 'No documents yet. Upload files or load the sample handbook.',
    chunksIndexed: 'chunks indexed',
    howTitle: 'How it works',
    howSteps: [
      'Files are parsed and split into overlapping chunks.',
      'Your question is matched against chunks with BM25.',
      'Top passages are sent to the LLM with a citation prompt.',
    ],
    chatTitle: 'Ask your documents',
    badge: 'RAG demo',
    emptyHeading: 'Ask questions, get answers with sources',
    emptyDesc:
      'Upload a PDF or Markdown file, then ask anything about it. Every answer cites the exact passages it used.',
    suggestions: [
      'How much does the Team plan cost?',
      'Is there a refund policy?',
      'How is my data protected?',
      'What AI features are included?',
    ],
    docsCount: (n) => `${n} doc${n > 1 ? 's' : ''}`,
    chunksCount: (n) => `${n} chunks`,
    you: 'You',
    assistant: 'DocQA',
    demoMode: 'demo mode',
    sources: 'Sources',
    placeholder: 'Ask a question about your documents…',
    placeholderEmpty: 'Upload a document to start…',
    send: 'Send',
    needDocError: 'Upload a document first, or try the sample document.',
    sampleFile: 'nimbus-handbook.md',
    sampleUrl: '/sample.md',
    langBtn: '中文',
    askError: 'Something went wrong',
  },
  zh: {
    subtitle: '上传文档 · 自由提问 · 答案带出处',
    clearAll: '清空',
    docs: '文档',
    processing: '解析中…',
    dropTitle: '拖拽文件到这里',
    dropSub: '或点击选择文件 · 支持 PDF、TXT、MD',
    sampleBtn: '加载示例文档',
    docEmpty: '还没有文档。上传文件，或加载示例文档试试。',
    chunksIndexed: '个片段已索引',
    howTitle: '工作原理',
    howSteps: [
      '文件解析后切成带重叠的片段（chunks）。',
      '用 BM25 将你的问题与片段做相关性匹配。',
      '最相关的段落连同引用要求一起发给大模型生成答案。',
    ],
    chatTitle: '向你的文档提问',
    badge: 'RAG 演示',
    emptyHeading: '有问题？直接问你的文档',
    emptyDesc: '上传 PDF 或 Markdown 文件，然后随便问。每个回答都会标注引用的原文段落。',
    suggestions: [
      '团队版怎么收费？',
      '退款政策是什么？',
      '我的数据安全吗？',
      '包含哪些 AI 功能？',
    ],
    docsCount: (n) => `${n} 个文档`,
    chunksCount: (n) => `${n} 个片段`,
    you: '我',
    assistant: 'DocQA',
    demoMode: '演示模式',
    sources: '引用来源',
    placeholder: '输入你想问的问题…',
    placeholderEmpty: '先上传一份文档再开始提问…',
    send: '发送',
    needDocError: '请先上传文档，或点击「加载示例文档」。',
    sampleFile: '云笺笔记产品手册.md',
    sampleUrl: '/sample-zh.md',
    langBtn: 'EN',
    askError: '出错了',
  },
};

function renderAnswer(text) {
  const parts = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let last = 0;
  let m;
  while ((m = regex.exec(text)) !== null) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    const token = m[0];
    if (token.startsWith('**')) {
      parts.push(<strong key={m.index}>{token.slice(2, -2)}</strong>);
    } else {
      parts.push(<code key={m.index}>{token.slice(1, -1)}</code>);
    }
    last = m.index + token.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

export default function Home() {
  const [lang, setLang] = useState('en');
  const [chunks, setChunks] = useState([]);
  const [docs, setDocs] = useState([]);
  const [messages, setMessages] = useState([]);
  const [question, setQuestion] = useState('');
  const [uploading, setUploading] = useState(false);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef(null);
  const messagesEndRef = useRef(null);

  const t = I18N[lang];

  const scrollToBottom = () => {
    requestAnimationFrame(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }));
  };

  const ingestFiles = useCallback(async (fileList) => {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    setUploading(true);
    setError('');
    try {
      const fd = new FormData();
      files.forEach((f) => fd.append('files', f));
      const res = await fetch('/api/ingest', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed');
      setChunks((prev) => [...prev, ...data.chunks]);
      const counts = {};
      data.chunks.forEach((c) => {
        counts[c.source] = (counts[c.source] || 0) + 1;
      });
      setDocs((prev) => {
        const map = new Map(prev.map((d) => [d.name, d.count]));
        Object.entries(counts).forEach(([name, count]) => {
          map.set(name, (map.get(name) || 0) + count);
        });
        return Array.from(map, ([name, count]) => ({ name, count }));
      });
      if (data.skipped?.length) {
        setError(`Skipped (unreadable or unsupported): ${data.skipped.join(', ')}`);
      }
    } catch (e) {
      setError(e.message || 'Upload failed');
    } finally {
      setUploading(false);
    }
  }, []);

  const loadSample = async () => {
    setUploading(true);
    setError('');
    try {
      const res = await fetch(t.sampleUrl);
      const text = await res.text();
      const file = new File([text], t.sampleFile, { type: 'text/markdown' });
      await ingestFiles([file]);
    } catch {
      setError('Could not load sample document.');
    } finally {
      setUploading(false);
    }
  };

  const clearAll = () => {
    setChunks([]);
    setDocs([]);
    setMessages([]);
    setQuestion('');
    setError('');
  };

  const ask = async (q) => {
    const query = (q ?? question).trim();
    if (!query || asking) return;
    if (!chunks.length) {
      setError(t.needDocError);
      return;
    }
    setError('');
    setQuestion('');
    setMessages((prev) => [...prev, { role: 'user', text: query }]);
    setAsking(true);
    scrollToBottom();
    try {
      const top = retrieve(query, chunks, 4);
      const res = await fetch('/api/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: query,
          context: top.map((x) => x.chunk),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Request failed');
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: data.answer,
          mode: data.mode,
          sources: top.map((x) => ({ source: x.chunk.source, text: x.chunk.text })),
        },
      ]);
    } catch (e) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: `${t.askError}: ${e.message || ''}`,
          error: true,
        },
      ]);
    } finally {
      setAsking(false);
      scrollToBottom();
    }
  };

  const hasDocs = chunks.length > 0;

  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand">
          <div className="logo">D</div>
          <div>
            <h1>DocQA</h1>
            <p>{t.subtitle}</p>
          </div>
        </div>
        <div className="top-actions">
          <button className="btn ghost" onClick={() => setLang(lang === 'en' ? 'zh' : 'en')}>
            {t.langBtn}
          </button>
          {hasDocs && (
            <button className="btn ghost" onClick={clearAll}>
              {t.clearAll}
            </button>
          )}
        </div>
      </header>

      <main className="layout">
        <aside className="panel docs-panel">
          <h2>{t.docs}</h2>

          <div
            className={`dropzone ${dragOver ? 'over' : ''}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              ingestFiles(e.dataTransfer.files);
            }}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
            }}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".pdf,.txt,.md,.markdown,.csv,.json,.html"
              hidden
              onChange={(e) => {
                ingestFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <div className="drop-icon">↑</div>
            <div className="drop-title">{uploading ? t.processing : t.dropTitle}</div>
            <div className="drop-sub">{t.dropSub}</div>
          </div>

          <button className="btn secondary full" onClick={loadSample} disabled={uploading}>
            {t.sampleBtn}
          </button>

          {error && <div className="error">{error}</div>}

          <div className="doc-list">
            {docs.map((d) => (
              <div className="doc-item" key={d.name}>
                <span className="doc-icon">▤</span>
                <div className="doc-meta">
                  <div className="doc-name" title={d.name}>
                    {d.name}
                  </div>
                  <div className="doc-count">
                    {d.count} {t.chunksIndexed}
                  </div>
                </div>
              </div>
            ))}
            {!docs.length && <div className="doc-empty">{t.docEmpty}</div>}
          </div>

          <div className="tip">
            <strong>{t.howTitle}</strong>
            <ol>
              {t.howSteps.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ol>
          </div>
        </aside>

        <section className="panel chat-panel">
          <div className="chat-header">
            <h2>{t.chatTitle}</h2>
            {hasDocs && (
              <span className="pill">
                {t.docsCount(docs.length)} · {t.chunksCount(chunks.length)}
              </span>
            )}
          </div>

          <div className="messages">
            {messages.length === 0 && (
              <div className="empty-state">
                <div className="empty-badge">{t.badge}</div>
                <h3>{t.emptyHeading}</h3>
                <p>{t.emptyDesc}</p>
                <div className="suggestions">
                  {t.suggestions.map((s) => (
                    <button
                      key={s}
                      className="suggestion"
                      disabled={!hasDocs}
                      onClick={() => ask(s)}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((m, i) => (
              <div key={i} className={`msg ${m.role}`}>
                <div className="msg-role">
                  {m.role === 'user' ? t.you : t.assistant}
                  {m.mode === 'demo' && <span className="tag">{t.demoMode}</span>}
                </div>
                <div className={`bubble ${m.error ? 'err' : ''}`}>
                  {renderAnswer(m.text)}
                </div>
                {m.sources?.length > 0 && (
                  <div className="sources">
                    <div className="sources-title">{t.sources}</div>
                    {m.sources.map((s, j) => (
                      <details key={j} className="source" open={j === 0}>
                        <summary>
                          <span className="cite">[{j + 1}]</span> {s.source}
                        </summary>
                        <p>{s.text}</p>
                      </details>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {asking && (
              <div className="msg assistant">
                <div className="msg-role">{t.assistant}</div>
                <div className="bubble typing">
                  <span></span>
                  <span></span>
                  <span></span>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          <form
            className="composer"
            onSubmit={(e) => {
              e.preventDefault();
              ask();
            }}
          >
            <input
              type="text"
              placeholder={hasDocs ? t.placeholder : t.placeholderEmpty}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              disabled={asking}
            />
            <button className="btn primary" type="submit" disabled={asking || !question.trim()}>
              {t.send}
            </button>
          </form>
        </section>
      </main>
    </div>
  );
}
