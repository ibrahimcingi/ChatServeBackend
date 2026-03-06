import { Pinecone } from '@pinecone-database/pinecone';
import OpenAI from "openai";
import dotenv from 'dotenv';
import crypto from "crypto";

dotenv.config();

const pc = new Pinecone({
  apiKey: process.env.VECTOR_DB_KEY
});


const client = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

const INDEX_NAME = "company-knowledge";
let index;

// ----------------------
// 1. Pinecone Index bağlantısı
// ----------------------

export async function connectPinecone() {
  const existing = await pc.listIndexes();
  const exists = existing.indexes.some(i => i.name === INDEX_NAME);

  // Eğer index varsa önce sil
  if (!exists) {
    console.log("Creating fresh index...");
    await pc.createIndex({
      name: INDEX_NAME,
      dimension: 1536,
      metric: "cosine",
      spec: {
        serverless: {
          cloud: "aws",
          region: "us-east-1"
        }
      },
      waitUntilReady: true
    });
    console.log("Index created!");
  }

  // Yeni endpoint'e bağlan
  index = pc.index(INDEX_NAME);
  console.log("Pinecone connected & index loaded!");
}



// ----------------------
// 2. Embedding oluşturma
// ----------------------
async function embed(text) {
  const res = await client.embeddings.create({
    model: "text-embedding-3-small",
    input: text,
  });

  return res.data[0].embedding;
}

// ----------------------
// 3. Chunking
// ----------------------
function chunkText(text, chunkSize = 400) {
  const sentences = text.split('.');
  let chunks = [];
  let current = "";

  for (let sentence of sentences) {
    if ((current + sentence).length > chunkSize) {
      chunks.push(current);
      current = "";
    }
    current += sentence + ".";
  }

  if (current.length > 0) chunks.push(current);

  return chunks;
}

function hash(text) {
  return crypto.createHash("sha256").update(text).digest("hex");
}

// ----------------------
// 4. metni Pinecone'a yükleme
// ----------------------
export async function uploadToPinecone(text) {
  if (!index) throw new Error("Pinecone is not connected. Call connectPinecone() first.");


  const chunks = chunkText(text);

  const vectors = await Promise.all(
    chunks.map(async (chunk, i) => ({
      id: `company-${hash(chunk)}`,
      values: await embed(chunk),
      metadata: { text: chunk },
    }))
  );

  await index.upsert(vectors);
  console.log("Knowledge uploaded!");
}

export async function SearchKnowledge(userMessage){
  const queryEmbedding = await embed(userMessage);

  const results = await index.query({
    topK: 5,
    vector: queryEmbedding,
    includeMetadata: true,
  });

  const context = results.matches
  .map(m => m.metadata.text)
  .join("\n\n");

  return context

}


