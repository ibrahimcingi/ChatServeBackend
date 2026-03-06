import redisClient from "./redisClient.js"; 

export async function saveMessage(phone, role, text) {
  const key = `conversation:${phone}`;

  const msg = JSON.stringify({
    role,
    text,
    timestamp: Date.now()
  });

  try {
    if (!redisClient.isOpen) {
      return false;
    }

    await redisClient.rPush(key, msg);
    await redisClient.expire(key, 60 * 20);
    return true;
  } catch (error) {
    console.warn("⚠️ Redis saveMessage skipped:", error.message);
    return false;
  }
}


export async function getConversationContext(phone, limit = 20) {
  const key = `conversation:${phone}`;

  try {
    if (!redisClient.isOpen) {
      return [];
    }

    const items = await redisClient.lRange(key, -limit, -1);
    return items.map(i => JSON.parse(i));
  } catch (error) {
    console.warn("⚠️ Redis getConversationContext skipped:", error.message);
    return [];
  }
}

export async function clearConversation(phone) {
  try {
    if (!redisClient.isOpen) {
      return false;
    }

    await redisClient.del(`conversation:${phone}`);
    return true;
  } catch (error) {
    console.warn("⚠️ Redis clearConversation skipped:", error.message);
    return false;
  }
}
