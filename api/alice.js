
export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).end();
  }

  if (req.query.token !== process.env.WEBHOOK_SECRET) {
    return res.status(403).end();
  }

  const body = req.body;
  const session = body.session || {};
  const state = body.state?.session || {};
  const command = body.request?.command || "";

  const answer = async (text, responseId = null) => {
    return res.status(200).json({
      version: "1.0",
      response: {
        text,
        end_session: false
      },
      session_state: {
        response_id: responseId
      }
    });
  };

  if (session.new) {
    return answer("Привет! Я ChatGPT. О чём поговорим?");
  }

  if (!command.trim()) {
    return answer("Я слушаю тебя. Что хочешь узнать?");
  }

  const controller = new AbortController();

  // Максимальное время ожидания OpenAI: 4 секунды
  const timeout = setTimeout(() => controller.abort(), 4400);

  try {
    const payload = {
      model: "gpt-6-luna",
      instructions:
        "Ты ChatGPT, голосовой помощник OpenAI. " +
        "Отвечай на русском языке, естественно и дружелюбно. " +
        "Давай содержательные и подробные ответы, если вопрос этого требует. " +
        "Не обрывай объяснения слишком рано. " +
        "Не используй Markdown, списки со специальной разметкой и эмодзи. " +
        "Пиши так, чтобы ответ было удобно слушать голосом.",

      input: command,
      max_output_tokens: 500
    };

    if (state.response_id) {
      payload.previous_response_id = state.response_id;
    }

    const response = await fetch(
      "https://api.openai.com/v1/responses",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${process.env.OPENAI_API_KEY}`
        },
        body: JSON.stringify(payload),
        signal: controller.signal
      }
    );

    if (!response.ok) {
      return answer("Не получилось получить ответ. Попробуй ещё раз.");
    }

    const data = await response.json();

    const text = data.output
      ?.flatMap(item => item.content || [])
      .filter(item => item.type === "output_text")
      .map(item => item.text)
      .join(" ")
      .trim();

    if (!text) {
      return answer("Не удалось сформировать ответ.");
    }

    return answer(text.slice(0, 1000), data.id);

  } catch (error) {
    return answer(
      "ChatGPT сейчас отвечает слишком долго. Попробуй ещё раз."
    );
  } finally {
    clearTimeout(timeout);
  }
}
