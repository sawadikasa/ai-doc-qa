import { chunkText } from '../../../lib/chunk';
import { extractText, getDocumentProxy } from 'unpdf';

export const runtime = 'nodejs';

export async function POST(req) {
  try {
    const form = await req.formData();
    const files = form.getAll('files').filter((f) => f && typeof f === 'object' && 'name' in f);
    if (!files.length) {
      return Response.json({ error: 'No files uploaded.' }, { status: 400 });
    }

    const chunks = [];
    const skipped = [];

    for (const file of files) {
      const name = file.name || 'document';
      const type = (file.type || '').toLowerCase();
      const lower = name.toLowerCase();
      let text = '';

      try {
        if (lower.endsWith('.pdf') || type === 'application/pdf') {
          const buffer = new Uint8Array(await file.arrayBuffer());
          const pdf = await getDocumentProxy(buffer);
          const res = await extractText(pdf, { mergePages: true });
          text = Array.isArray(res.text) ? res.text.join('\n\n') : res.text;
        } else if (
          /\.(txt|md|markdown|csv|json|html?)$/.test(lower) ||
          type.startsWith('text/')
        ) {
          text = await file.text();
        } else {
          skipped.push(name);
          continue;
        }
      } catch {
        skipped.push(name);
        continue;
      }

      const parts = chunkText(text);
      if (!parts.length) {
        skipped.push(name);
        continue;
      }
      parts.forEach((t, i) => {
        chunks.push({ id: `${name}#${i}`, source: name, text: t });
      });
    }

    if (!chunks.length) {
      return Response.json(
        { error: 'No readable text found. Supported formats: PDF, TXT, Markdown.' },
        { status: 400 }
      );
    }

    return Response.json({ chunks, skipped });
  } catch (e) {
    return Response.json(
      { error: 'Failed to parse file: ' + (e?.message || 'unknown error') },
      { status: 500 }
    );
  }
}
