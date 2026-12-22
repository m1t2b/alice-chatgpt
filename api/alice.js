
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
    return answer(
      "Привет! Я ChatGPT. О чём поговорим?"
    );
  }

  if (!command.trim()) {
    return answer("Я слушаю тебя. Что хочешь узнать?");
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(
      () => controller.abort(),
      3400
    );

    const payload = {
      model: "gpt-6-luna",
      instructions:
  "Ты ChatGPT, голосовой помощник OpenAI. " +
  "Отвечай на русском языке, естественно и дружелюбно. " +
  "Если спрашивают о модели, называй фактическую модель, " +
  "указанную в настройке API, не выдумывай другие версии. " +
  "Не используй Markdown. Отвечай кратко, " +
  "чтобы ответы удобно было слушать.",
      input: command,
      max_output_tokens: 180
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
          "Authorization":
            `Bearer ${process.env.OPENAI_API_KEY}`
        },
        body: JSON.stringify(payload),
        signal: controller.signal
      }
    );

    clearTimeout(timeout);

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
  }
}
