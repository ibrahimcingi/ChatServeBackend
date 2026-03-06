import OpenAI from 'openai';
import { SearchKnowledge } from '../../database/PineCone.js';
import { getConversationContext } from '../../redis/redis.js';

const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

function buildSystemPrompt({ context, history }) {
  const historyLines = history.map((item) => `${item.role}: ${item.text}`).join('\n');

  return [
    'You are a helpful business assistant.',
    'Use company context when relevant. If user asks unrelated questions, answer politely and naturally.',
    'Keep replies concise and useful for WhatsApp chat.',
    '',
    'Company context:',
    context || 'No context available.',
    '',
    'Conversation history (most recent last):',
    historyLines || 'No prior messages.',
  ].join('\n');
}

function normalizeModelOutput(response) {
  if (response?.output_text?.trim()) {
    return response.output_text.trim();
  }

  const firstChunk = response?.output?.[0]?.content?.[0];
  if (firstChunk?.type === 'output_text' && firstChunk?.text?.trim()) {
    return firstChunk.text.trim();
  }

  return null;
}

export async function generateAIReply({ phone, userMessage }) {
  const [history, context] = await Promise.all([
    getConversationContext(phone, 12),
    SearchKnowledge(userMessage).catch(() => ''),
  ]);

  const systemPrompt = buildSystemPrompt({ context, history });

  const response = await client.responses.create({
    model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
    input: [
      {
        role: 'system',
        content: systemPrompt,
      },
      {
        role: 'user',
        content: userMessage,
      },
    ],
  });

  const replyText = normalizeModelOutput(response);

  if (!replyText) {
    throw new Error('OpenAI returned an empty response.');
  }

  console.log('✅ OpenAI reply generated', {
    phone,
    historyCount: history.length,
    hasContext: Boolean(context),
    replyLength: replyText.length,
  });

  return replyText;
}
