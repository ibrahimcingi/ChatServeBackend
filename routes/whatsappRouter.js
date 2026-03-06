import express from 'express';
import {
  extractTextMessages,
  summarizeWebhookPayload,
  verifyWhatsAppWebhook,
} from '../services/whatsapp/whatsappGraphService.js';
import { runWhatsAppN8NTriggerWorkflow } from '../services/workflows/whatsappN8nWorkflow.js';

export const WhatsAppRouter = express.Router();
let lastWebhookEvent = null;

WhatsAppRouter.use((req, _res, next) => {
  console.log('🌐 WhatsApp route hit', {
    method: req.method,
    path: req.path,
    at: new Date().toISOString(),
  });
  next();
});

WhatsAppRouter.get('/debug/ping', (_req, res) => {
  return res.status(200).json({ ok: true, service: 'whatsapp-router' });
});

WhatsAppRouter.get('/webhook', verifyWhatsAppWebhook);

WhatsAppRouter.post('/webhook', async (req, res) => {
  const requestId = `wa_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const payloadSummary = summarizeWebhookPayload(req.body);
  lastWebhookEvent = {
    requestId,
    receivedAt: new Date().toISOString(),
    payloadSummary,
    parsedCount: 0,
    processed: [],
  };
  console.log('📥 Webhook received', { requestId, payloadSummary });

  const messages = extractTextMessages(req.body);
  lastWebhookEvent.parsedCount = messages.length;
  console.log('🔎 Parsed text messages', { requestId, count: messages.length });

  if (!messages.length) {
    console.log('ℹ️ No text messages to process', { requestId });
    return res.sendStatus(200);
  }

  for (const message of messages) {
    console.log('🧩 Processing inbound message', {
      requestId,
      messageId: message.id,
      from: message.from,
      preview: message.text.slice(0, 80),
    });

    try {
      const n8nResult = await runWhatsAppN8NTriggerWorkflow({
        from: message.from,
        text: message.text,
        messageId: message.id,
        requestId,
        rawPayload: req.body,
      });
      lastWebhookEvent.processed.push({
        messageId: message.id,
        from: message.from,
        status: 'ok',
        n8nStatus: n8nResult.status,
      });
    } catch (error) {
      console.error('❌ WhatsApp workflow error', {
        requestId,
        messageId: message.id,
        from: message.from,
        error: error.message,
      });
      lastWebhookEvent.processed.push({
        messageId: message.id,
        from: message.from,
        status: 'error',
        error: error.message,
      });
    }
  }

  console.log('📤 Webhook request handled', { requestId });
  return res.sendStatus(200);
});

WhatsAppRouter.get('/debug/last-event', (_req, res) => {
  if (!lastWebhookEvent) {
    return res.status(404).json({ message: 'No webhook event received yet.' });
  }

  return res.status(200).json(lastWebhookEvent);
});

WhatsAppRouter.post('/test', async (req, res) => {
  const { from, text } = req.body;

  if (!from || !text) {
    return res.status(400).json({
      error: 'from ve text alanlari zorunludur.',
    });
  }

  try {
    const requestId = `wa_test_${Date.now()}`;
    const result = await runWhatsAppN8NTriggerWorkflow({
      from,
      text,
      messageId: `test_${Date.now()}`,
      requestId,
      rawPayload: req.body,
    });
    return res.status(200).json(result);
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});
