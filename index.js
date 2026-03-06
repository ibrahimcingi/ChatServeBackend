import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { UserRouter } from './routes/userRouter.js';
import { AuthRouter } from './auth/auth.js';
import { WhatsAppRouter } from './routes/whatsappRouter.js';
import { AdminRouter } from './routes/adminRouter.js';
import { connectDB } from './database/mongo.js';
import { connectPinecone, uploadToPinecone } from './database/PineCone.js';
import { connectRedis } from './redis/redisClient.js';

dotenv.config();

const app = express();

app.use(
  cors({
    origin: ['http://localhost:5173'],
    credentials: true,
  })
);

app.use(express.json());

app.use('/api/users', UserRouter);
app.use('/api/auth', AuthRouter);
app.use('/api/whatsapp', WhatsAppRouter);
app.use('/api/admin', AdminRouter);

app.get('/', (_req, res) => {
  res.json({ message: 'Backend calisiyor' });
});

async function bootstrap() {
  await connectRedis();
  try {
    await connectDB();
  } catch (error) {
    console.warn('⚠️ MongoDB unavailable, continuing without DB during startup.');
  }

  try {
    await connectPinecone();
  } catch (error) {
    console.warn('⚠️ Pinecone unavailable, continuing without vector DB during startup.');
  }

  if (process.env.SEED_COMPANY_KNOWLEDGE === 'true') {
    const defaultKnowledge =
      'Firmamiz web tasarim, sosyal medya yonetimi, SEO ve dijital danismanlik hizmetleri sunar. Calisma saatleri: 09:00 - 18:00. Destek email: destek@example.com';

    try {
      await uploadToPinecone(defaultKnowledge);
    } catch (error) {
      console.warn('⚠️ Knowledge seed skipped because Pinecone is unavailable.');
    }
  }

  const PORT = process.env.PORT || 8000;
  app.listen(PORT, () => {
    console.log(`Server ${PORT} portunda calisiyor`);
  });
}

bootstrap().catch((error) => {
  console.error('Server bootstrap failed:', error.message);
  process.exit(1);
});
