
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
  const command = (body.request?.command || "").trim();

  const answer = (text, responseId = null) => {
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

  // Новая сессия — забываем предыдущий разговор
  if (session.new) {
    return answer("Привет! Я ChatGPT. О чём поговорим?");
  }

  if (!command) {
    return answer(
      "Я слушаю тебя. Что хочешь узнать?",
      state.response_id || null
    );
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3900);

  try {
    const payload = {
      model: "gpt-6-luna",

      instructions:
        "Ты ChatGPT, голосовой помощник OpenAI. " +
        "Отвечай на русском языке, естественно и дружелюбно. " +
        "Обязательно учитывай весь предыдущий разговор. " +
        "Помни вопросы пользователя и свои предыдущие ответы. " +
        "Если пользователь говорит продолжи, продолжай предыдущую мысль. " +
        "Отвечай содержательно, но так, чтобы текст было удобно слушать. " +
        "Не используй Markdown, таблицы и специальные символы. " +
        "Не повторяй уже сказанное без необходимости.",

      input: command,
      max_output_tokens: 300
    };

    // Продолжаем предыдущий разговор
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
      return answer(
        "Не получилось получить ответ. Попробуй ещё раз.",
        state.response_id || null
      );
    }

    const data = await response.json();

    const text = data.output
      ?.flatMap(item => item.content || [])
      .filter(item => item.type === "output_text")
      .map(item => item.text)
      .join(" ")
      .trim();

    if (!text) {
      return answer(
        "Не удалось сформировать ответ.",
        state.response_id || null
      );
    }

    return answer(text.slice(0, 1000), data.id);

  } catch (error) {
    return answer(
      "ChatGPT отвечает слишком долго. Попробуй ещё раз.",
      state.response_id || null
    );
  } finally {
    clearTimeout(timeout);
  }
}
