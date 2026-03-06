const DEFAULT_N8N_WEBHOOK_URL = 'https://shopfreska.app.n8n.cloud/webhook/wp-bot';

function getN8NWebhookUrl() {
  return process.env.N8N_WHATSAPP_WEBHOOK_URL || DEFAULT_N8N_WEBHOOK_URL;
}

function normalizeWaId(value) {
  const digits = String(value || '').replace(/\D/g, '');
  return digits ? `+${digits}` : '';
}

export async function runWhatsAppN8NTriggerWorkflow({ from, text, messageId, requestId, rawPayload }) {
  const webhookUrl = getN8NWebhookUrl();
  const waId = normalizeWaId(from);
  const conversationId = waId ? `whatsapp:${waId}` : '';

  console.log('▶️ n8n trigger started', {
    requestId,
    messageId,
    from,
    waId,
    conversationId,
    webhookUrl,
  });

  const controller = new AbortController();
  const timeoutMs = Number(process.env.N8N_TRIGGER_TIMEOUT_MS || 15000);
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        source: 'whatsapp-cloud-webhook',
        requestId,
        messageId,
        from,
        wa_id: waId,
        sessionId: waId,
        conversationId,
        text,
        receivedAt: new Date().toISOString(),
        raw: rawPayload,
      }),
      signal: controller.signal,
    });

    const responseText = await response.text();

    if (!response.ok) {
      throw new Error(`n8n trigger failed (${response.status}): ${responseText}`);
    }

    console.log('✅ n8n trigger completed', {
      requestId,
      messageId,
      from,
      status: response.status,
      responsePreview: responseText.slice(0, 160),
    });

    return {
      ok: true,
      status: response.status,
      body: responseText,
    };
  } finally {
    clearTimeout(timeout);
  }
}
