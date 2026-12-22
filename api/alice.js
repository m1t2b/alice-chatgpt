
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

  if (session.new) {
    return answer("Привет! Я ChatGPT. О чём поговорим?");
  }

  if (!command) {
    return answer("Я слушаю тебя. Что хочешь узнать?");
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3900);

  try {
    const isContinue = /^(продолжи|продолжай|дальше|расскажи подробнее|ещё)$/i.test(command);

    const payload = {
      model: "gpt-6-luna",
      instructions:
        "Ты ChatGPT, голосовой помощник. " +
        "Отвечай на русском языке естественно и дружелюбно. " +
        "Отвечай содержательно, но учитывай ограничение времени голосового ответа. " +
        "Обычно используй 2-5 предложений. " +
        "Если вопрос требует подробного объяснения, дай первую законченную часть. " +
        "Не обрывай предложения и не перечисляй слишком много деталей. " +
        "Если пользователь говорит продолжи, продолжай предыдущую мысль. " +
        "Не используй Markdown, таблицы и специальные символы. " +
        "Текст должен быть удобен для произношения.",

      input: isContinue
        ? "Продолжи предыдущий ответ подробнее, не повторяя уже сказанное."
        : command,

      max_output_tokens: 300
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

    return answer(text, data.id);

  } catch (error) {
    return answer(
      "Ответ формируется слишком долго. Попробуй задать вопрос немного короче."
    );
  } finally {
    clearTimeout(timeout);
  }
}
