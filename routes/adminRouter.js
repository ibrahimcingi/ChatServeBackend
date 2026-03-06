import express from 'express';
import { getAdminChatConversations } from '../services/admin/chatConversationService.js';
import { getHumanHandoffList, submitHumanHandoffInstruction } from '../services/admin/humanHandoffService.js';
import { openHumanHandoffStream } from '../services/admin/humanHandoffStreamService.js';

export const AdminRouter = express.Router();

AdminRouter.get('/chat-conversations', async (req, res) => {
  const parsedLimit = Number.parseInt(req.query.limit, 10);
  const limit = Number.isNaN(parsedLimit) ? 100 : parsedLimit;

  try {
    const conversations = await getAdminChatConversations(limit);

    return res.status(200).json({
      success: true,
      count: conversations.length,
      data: conversations,
    });
  } catch (error) {
    console.error('❌ Admin chat conversation fetch failed:', error.message);
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});

AdminRouter.get('/human-handoff', async (req, res) => {
  const parsedLimit = Number.parseInt(req.query.limit, 10);
  const limit = Number.isNaN(parsedLimit) ? 100 : parsedLimit;

  try {
    const rows = await getHumanHandoffList(limit);
    return res.status(200).json({
      success: true,
      count: rows.length,
      data: rows,
    });
  } catch (error) {
    console.error('❌ Human handoff fetch failed:', error.message);
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});

AdminRouter.get('/human-handoff/stream', async (req, res) => {
  await openHumanHandoffStream(req, res);
});

AdminRouter.post('/human-handoff/instruction', async (req, res) => {
  const { hedef_oturum_id, admin_talimati } = req.body || {};
  const hasValidSessionId =
    typeof hedef_oturum_id === 'string' && hedef_oturum_id.trim().length > 0;
  const hasValidInstruction =
    typeof admin_talimati === 'string' && admin_talimati.trim().length > 0;

  if (!hasValidSessionId || !hasValidInstruction) {
    return res.status(400).json({
      success: false,
      message: 'Gonderim basarisiz oldu',
      error: 'hedef_oturum_id ve admin_talimati zorunludur.',
    });
  }

  try {
    await submitHumanHandoffInstruction({ hedef_oturum_id, admin_talimati });
    return res.status(200).json({
      success: true,
      message: 'Talimat iletildi',
    });
  } catch (error) {
    console.error('❌ Human handoff instruction failed:', error.message);
    const statusCode = Number.isInteger(error?.status) ? error.status : 500;
    return res.status(statusCode).json({
      success: false,
      message: 'Gonderim basarisiz oldu',
      error: error.message,
    });
  }
});
