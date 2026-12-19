function normalize(text) {
  return (text || '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function splitToUnits(text, maxLen) {
  const units = [];
  for (const para of text.split(/\n\n+/)) {
    const p = para.trim();
    if (!p) continue;
    if (p.length <= maxLen) {
      units.push(p);
      continue;
    }
    const sentences = p.match(/[^.!?。！？]+[.!?。！？]+|[^.!?。！？]+$/g) || [p];
    let buf = '';
    for (const s of sentences) {
      if (s.length > maxLen) {
        if (buf.trim()) {
          units.push(buf.trim());
          buf = '';
        }
        for (let i = 0; i < s.length; i += maxLen) {
          units.push(s.slice(i, i + maxLen));
        }
      } else if (buf && (buf + s).length > maxLen) {
        units.push(buf.trim());
        buf = s;
      } else {
        buf += s;
      }
    }
    if (buf.trim()) units.push(buf.trim());
  }
  return units;
}

/**
 * Split markdown into heading-delimited sections so each chunk stays
 * within one topic. Plain text becomes a single section.
 */
function splitSections(text) {
  const sections = [];
  let cur = { heading: '', body: '' };
  for (const line of text.split('\n')) {
    if (/^#{1,6}\s+\S/.test(line)) {
      if (cur.heading || cur.body.trim()) sections.push(cur);
      cur = { heading: line.trim(), body: '' };
    } else {
      cur.body += (cur.body ? '\n' : '') + line;
    }
  }
  if (cur.heading || cur.body.trim()) sections.push(cur);
  return sections;
}

function packUnits(units, maxLen, overlap) {
  const out = [];
  let cur = '';
  for (const u of units) {
    if (cur && (cur + '\n\n' + u).length > maxLen) {
      out.push(cur);
      const tail = overlap > 0 ? cur.slice(-overlap) : '';
      cur = tail ? tail + '\n\n' + u : u;
    } else {
      cur = cur ? cur + '\n\n' + u : u;
    }
  }
  if (cur) out.push(cur);
  return out;
}

/**
 * Split a document into overlapping chunks suitable for retrieval.
 * - Markdown headings create section boundaries (each chunk keeps its heading).
 * - Chinese/CJK-heavy text uses a smaller chunk size since chars carry more meaning.
 */
export function chunkText(text, { maxLen, overlap = 120 } = {}) {
  const clean = normalize(text);
  if (!clean) return [];

  const cjkCount = (clean.match(/[\u4e00-\u9fff]/g) || []).length;
  const limit = maxLen || (cjkCount > clean.length * 0.3 ? 450 : 800);

  const chunks = [];
  for (const section of splitSections(clean)) {
    const heading = section.heading;
    const body = section.body.trim();
    if (!body) {
      if (heading) chunks.push(heading);
      continue;
    }
    const prefixLen = heading ? heading.length + 2 : 0;
    const units = splitToUnits(body, Math.max(limit - prefixLen, 120));
    for (const piece of packUnits(units, Math.max(limit - prefixLen, 120), overlap)) {
      chunks.push(heading ? `${heading}\n\n${piece}` : piece);
    }
  }
  return chunks;
}
