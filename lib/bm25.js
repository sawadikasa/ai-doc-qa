const STOPWORDS = new Set(
  'a an and are as at be but by can do for from has have how i in is it its of on or that the this to was were what when where which who will with you your'.split(
    ' '
  )
);

/**
 * Lightweight BM25 retrieval — no external embeddings service required.
 * Supports English words and Chinese bigrams.
 */
export function tokenize(text) {
  const lower = (text || '').toLowerCase();
  const words = lower.match(/[a-z0-9]+|[\u4e00-\u9fff]+/g) || [];
  const tokens = [];
  for (const w of words) {
    if (/^[\u4e00-\u9fff]/.test(w)) {
      if (w.length === 1) tokens.push(w);
      for (let i = 0; i < w.length - 1; i++) tokens.push(w.slice(i, i + 2));
    } else if (!STOPWORDS.has(w)) {
      tokens.push(w);
    }
  }
  return tokens;
}

/**
 * @param {string} query
 * @param {{id:string, source:string, text:string}[]} chunks
 * @param {number} topK
 */
export function retrieve(query, chunks, topK = 4) {
  if (!query || !chunks || !chunks.length) return [];
  const docs = chunks.map((c) => tokenize(c.text));
  const N = docs.length;
  const avgdl = docs.reduce((a, d) => a + d.length, 0) / (N || 1);

  const df = new Map();
  for (const d of docs) {
    for (const t of new Set(d)) df.set(t, (df.get(t) || 0) + 1);
  }

  const k1 = 1.5;
  const b = 0.75;
  const qTokens = tokenize(query);

  return chunks
    .map((chunk, i) => {
      const d = docs[i];
      const tf = new Map();
      for (const t of d) tf.set(t, (tf.get(t) || 0) + 1);
      let score = 0;
      for (const q of qTokens) {
        const f = tf.get(q) || 0;
        if (!f) continue;
        const n = df.get(q) || 0;
        const idf = Math.log(1 + (N - n + 0.5) / (n + 0.5));
        score += (idf * f * (k1 + 1)) / (f + k1 * (1 - b + (b * d.length) / (avgdl || 1)));
      }
      return { chunk, score };
    })
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
}
