import { generateAIReply } from '../ai/openaiReplyService.js';
import { saveMessage } from '../../redis/redis.js';
import { sendWhatsAppTextMessage } from '../whatsapp/whatsappGraphService.js';

export async function runWhatsAppAIWorkflow({ from, text, requestId }) {
  console.log('▶️ Workflow started', { requestId, from });
  const userSaved = await saveMessage(from, 'user', text);
  if (!userSaved) {
    console.warn('⚠️ User message not saved to Redis', { requestId, from });
  }

  const replyText = await generateAIReply({
    phone: from,
    userMessage: text,
  });

  const assistantSaved = await saveMessage(from, 'assistant', replyText);
  if (!assistantSaved) {
    console.warn('⚠️ Assistant message not saved to Redis', { requestId, from });
  }

  await sendWhatsAppTextMessage(from, replyText);
  console.log('✅ Workflow completed', {
    requestId,
    from,
    replyLength: replyText.length,
  });

  return replyText;
}
