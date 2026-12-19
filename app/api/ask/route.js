export const runtime = 'nodejs';
export const maxDuration = 30;

export async function POST(req) {
  try {
    const { question, context } = await req.json();
    if (!question || !Array.isArray(context) || !context.length) {
      return Response.json({ error: 'Missing question or context.' }, { status: 400 });
    }

    const apiKey = process.env.LLM_API_KEY;
    const baseUrl = (process.env.LLM_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
    const model = process.env.LLM_MODEL || 'gpt-4o-mini';

    // Demo mode: no API key configured -> return the best matching passage
    // so the app is still fully usable as an online demo.
    if (!apiKey) {
      const top = context[0];
      const excerpt =
        top.text.length > 500 ? top.text.slice(0, 500).trim() + '…' : top.text;
      const zh = /[\u4e00-\u9fff]/.test(question);
      const answer = zh
        ? `**演示模式**（未配置 \`LLM_API_KEY\`）。以下是与你的问题最相关的原文段落：\n\n${excerpt}\n\n[1]\n\n_配置 \`LLM_API_KEY\`（以及可选的 \`LLM_BASE_URL\` / \`LLM_MODEL\`）即可启用完整的 AI 生成回答。_`
        : `**Demo mode** (no \`LLM_API_KEY\` configured). Here is the most relevant passage from your documents:\n\n${excerpt}\n\n[1]\n\n_Add \`LLM_API_KEY\` (and optionally \`LLM_BASE_URL\` / \`LLM_MODEL\`) to enable full AI-generated answers._`;
      return Response.json({ mode: 'demo', answer });
    }

    const contextText = context
      .map((c, i) => `[${i + 1}] Source: ${c.source}\n${c.text}`)
      .join('\n\n---\n\n');

    const system = `You are a helpful assistant that answers questions strictly based on the provided document excerpts. Rules:
- Use ONLY the information in the excerpts below.
- Cite the excerpts you use with bracketed numbers like [1], [2].
- If the answer is not in the excerpts, say you couldn't find it in the documents and briefly suggest what to check.
- Answer in the same language as the user's question. Be concise and well-structured.

Excerpts:
${contextText}`;

    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: question },
        ],
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      return Response.json(
        { error: `LLM request failed (${res.status}): ${errText.slice(0, 300)}` },
        { status: 502 }
      );
    }

    const data = await res.json();
    const answer = data?.choices?.[0]?.message?.content?.trim() || 'No answer returned.';
    return Response.json({ mode: 'llm', model, answer });
  } catch (e) {
    return Response.json({ error: e?.message || 'Unknown error' }, { status: 500 });
  }
}
