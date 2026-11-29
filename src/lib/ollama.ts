export interface OllamaModelInfo {
  name: string;
  size: number;
  modifiedAt: string;
  parameterSize?: string;
  family?: string;
}

export interface OllamaHealthResult {
  connected: boolean;
  baseUrl: string;
  models: OllamaModelInfo[];
  error?: string;
}

function normalizeUrl(baseUrl: string): string {
  return baseUrl.trim().replace(/\/+$/, "");
}

export function isThinkingModel(modelName: string): boolean {
  const lower = modelName.toLowerCase();
  return (
    lower.includes("qwen3") ||
    lower.includes("deepseek-r1") ||
    lower.includes("qwq") ||
    lower.includes("thinking")
  );
}

export function stripThinkingTags(text: string): string {
  return text
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/^\s*<\/think>\s*/i, "")
    .trim();
}

export async function checkOllamaHealth(
  baseUrl: string,
  timeoutMs = 5000
): Promise<OllamaHealthResult> {
  const cleanUrl = normalizeUrl(baseUrl);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${cleanUrl}/api/tags`, {
      method: "GET",
      signal: controller.signal,
      cache: "no-store",
    });

    if (!response.ok) {
      return {
        connected: false,
        baseUrl: cleanUrl,
        models: [],
        error: `Ollama respondió con HTTP ${response.status}`,
      };
    }

    const data = (await response.json()) as {
      models?: Array<{
        name: string;
        size?: number;
        modified_at?: string;
        details?: { parameter_size?: string; family?: string };
      }>;
    };

    const models: OllamaModelInfo[] = (data.models ?? []).map((m) => ({
      name: m.name,
      size: m.size ?? 0,
      modifiedAt: m.modified_at ?? "",
      parameterSize: m.details?.parameter_size,
      family: m.details?.family,
    }));

    return {
      connected: true,
      baseUrl: cleanUrl,
      models,
    };
  } catch (err) {
    const message =
      err instanceof Error
        ? err.name === "AbortError"
          ? `Tiempo de espera agotado (${timeoutMs}ms) al conectar con ${cleanUrl}`
          : err.message
        : "Error desconocido al conectar con Ollama";
    return {
      connected: false,
      baseUrl: cleanUrl,
      models: [],
      error: message,
    };
  } finally {
    clearTimeout(timer);
  }
}

async function callOllamaChatStream(params: {
  cleanUrl: string;
  model: string;
  systemPrompt: string;
  userPrompt: string;
  disableThinking: boolean;
  timeoutMs: number;
}): Promise<{ content: string; modelUsed: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), params.timeoutMs);

  try {
    const body: Record<string, unknown> = {
      model: params.model,
      stream: true,
      keep_alive: "10m",
      options: {
        temperature: 0.3,
        num_predict: 1400,
      },
      messages: [
        { role: "system", content: params.systemPrompt },
        { role: "user", content: params.userPrompt },
      ],
    };

    if (params.disableThinking) {
      body.think = false;
    }

    const response = await fetch(`${params.cleanUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      cache: "no-store",
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      let detail = `HTTP ${response.status}`;
      try {
        const errJson = (await response.json()) as { error?: string };
        if (errJson.error) detail = errJson.error;
      } catch {
        // ignore JSON parse failure
      }
      throw new Error(`Error de Ollama (${params.model}): ${detail}`);
    }

    if (!response.body) {
      const data = (await response.json()) as {
        model?: string;
        message?: { content?: string };
      };
      return {
        content: stripThinkingTags(data.message?.content ?? ""),
        modelUsed: data.model || params.model,
      };
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let fullContent = "";
    let modelUsed = params.model;

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line) continue;
        const chunk = JSON.parse(line) as {
          model?: string;
          message?: { content?: string };
          error?: string;
        };
        if (chunk.error) {
          throw new Error(`Error de Ollama (${params.model}): ${chunk.error}`);
        }
        if (chunk.model) modelUsed = chunk.model;
        if (chunk.message?.content) {
          fullContent += chunk.message.content;
        }
      }
    }

    if (buffer.trim()) {
      try {
        const tail = JSON.parse(buffer.trim()) as {
          model?: string;
          message?: { content?: string };
        };
        if (tail.model) modelUsed = tail.model;
        if (tail.message?.content) {
          fullContent += tail.message.content;
        }
      } catch {
        // ignore trailing partial line
      }
    }

    return {
      content: stripThinkingTags(fullContent),
      modelUsed,
    };
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error(
        `Ollama superó el tiempo máximo de respuesta (${Math.round(params.timeoutMs / 1000)}s). Si usas CPU, prueba un modelo más ligero (ej. llama3.2 o qwen3:4b).`
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function generateWithOllama(params: {
  baseUrl: string;
  model: string;
  systemPrompt: string;
  userPrompt: string;
  timeoutMs?: number;
}): Promise<{ content: string; durationMs: number; modelUsed: string }> {
  const cleanUrl = normalizeUrl(params.baseUrl);
  // 10 minutes default so CPU-only / large models have plenty of time with streaming enabled
  const timeoutMs = params.timeoutMs ?? 600_000;
  const startedAt = Date.now();
  const tryDisableThinking = isThinkingModel(params.model);

  let result: { content: string; modelUsed: string };

  try {
    result = await callOllamaChatStream({
      cleanUrl,
      model: params.model,
      systemPrompt: params.systemPrompt,
      userPrompt: params.userPrompt,
      disableThinking: tryDisableThinking,
      timeoutMs,
    });
  } catch (err) {
    // Some Ollama versions/models reject `think: false` with 400; retry cleanly without it
    const msg = err instanceof Error ? err.message.toLowerCase() : "";
    if (
      tryDisableThinking &&
      (msg.includes("think") || msg.includes("400"))
    ) {
      result = await callOllamaChatStream({
        cleanUrl,
        model: params.model,
        systemPrompt: params.systemPrompt,
        userPrompt: params.userPrompt,
        disableThinking: false,
        timeoutMs,
      });
    } else {
      throw err;
    }
  }

  if (!result.content) {
    throw new Error(
      "Ollama devolvió una respuesta vacía. Verifica que el modelo esté descargado y operativo."
    );
  }

  return {
    content: result.content,
    durationMs: Date.now() - startedAt,
    modelUsed: result.modelUsed,
  };
}
