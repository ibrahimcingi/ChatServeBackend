const GRAPH_API_VERSION = process.env.WHATSAPP_GRAPH_VERSION || 'v21.0';

function getAccessToken() {
  return process.env.WHATSAPP_ACCESS_TOKEN || process.env.WPToken;
}

function getPhoneNumberId() {
  return process.env.WHATSAPP_PHONE_NUMBER_ID || process.env.WPNUMBERID;
}

function getVerifyToken() {
  return (
    process.env.WHATSAPP_VERIFY_TOKEN ||
    process.env.WP_VERIFY_TOKEN ||
    process.env.WPToken
  );
}

export function verifyWhatsAppWebhook(req, res) {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode === 'subscribe' && token === getVerifyToken()) {
    console.log('✅ WhatsApp webhook verify success');
    return res.status(200).send(challenge);
  }

  console.warn('❌ WhatsApp webhook verify failed', {
    mode,
    tokenProvided: Boolean(token),
    tokenMatched: token === getVerifyToken(),
  });
  return res.sendStatus(403);
}

export function extractTextMessages(payload) {
  const results = [];
  const entries = payload?.entry || [];

  for (const entry of entries) {
    const changes = entry?.changes || [];

    for (const change of changes) {
      const value = change?.value;
      const messages = value?.messages || [];

      for (const message of messages) {
        if (message?.type !== 'text') {
          continue;
        }

        const text = message?.text?.body?.trim();
        const from = message?.from;

        if (!text || !from) {
          continue;
        }

        results.push({
          id: message.id,
          from,
          text,
        });
      }
    }
  }

  return results;
}

export function summarizeWebhookPayload(payload) {
  const entries = payload?.entry || [];
  let changesCount = 0;
  let messagesCount = 0;
  let textMessagesCount = 0;

  for (const entry of entries) {
    const changes = entry?.changes || [];
    changesCount += changes.length;

    for (const change of changes) {
      const messages = change?.value?.messages || [];
      messagesCount += messages.length;
      textMessagesCount += messages.filter((m) => m?.type === 'text').length;
    }
  }

  return {
    entries: entries.length,
    changes: changesCount,
    messages: messagesCount,
    textMessages: textMessagesCount,
  };
}

export async function sendWhatsAppTextMessage(to, text) {
  const token = getAccessToken();
  const phoneNumberId = getPhoneNumberId();

  if (!token || !phoneNumberId) {
    throw new Error('WhatsApp credentials missing. Set token and phone number id env vars.');
  }

  const response = await fetch(
    `https://graph.facebook.com/${GRAPH_API_VERSION}/${phoneNumberId}/messages`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to,
        type: 'text',
        text: { body: text },
      }),
    }
  );

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`WhatsApp send failed (${response.status}): ${errorText}`);
  }

  const result = await response.json();
  console.log('✅ WhatsApp outbound sent', {
    to,
    messageId: result?.messages?.[0]?.id,
  });
  return result;
}
