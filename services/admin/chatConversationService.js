import mongoose from 'mongoose';
import { getSupabasePool } from '../../database/supabase.js';

const schemaCache = new Map();

function normalizePhone(value) {
  if (!value) {
    return '';
  }

  return String(value).replace(/\D/g, '');
}

function toReadablePhone(value) {
  const normalized = normalizePhone(value);

  if (!normalized) {
    return '';
  }

  return normalized.startsWith('+') ? normalized : `+${normalized}`;
}

function pickString(...candidates) {
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim()) {
      return candidate.trim();
    }
  }

  return '';
}

function tryParseJson(value) {
  if (typeof value !== 'string') {
    return null;
  }

  try {
    return JSON.parse(value);
  } catch (_error) {
    return null;
  }
}

function extractMessageTextFromItem(item) {
  if (!item) {
    return '';
  }

  if (typeof item === 'string') {
    return item;
  }

  const direct = pickString(
    item?.content,
    item?.text,
    item?.message,
    item?.response,
    item?.output,
    item?.data?.content,
    item?.data?.text,
    item?.data?.message
  );

  if (!direct) {
    return '';
  }

  const parsed = tryParseJson(direct);
  if (!parsed) {
    return direct;
  }

  const nestedText = pickString(
    parsed?.output?.cevap,
    parsed?.output?.replyText,
    parsed?.cevap,
    parsed?.replyText,
    parsed?.message
  );

  return nestedText || direct;
}

function extractLastMessage(doc) {
  const direct = pickString(doc?.last_message, doc?.lastMessage, doc?.message, doc?.text);
  if (direct) {
    return direct;
  }

  const listCandidates = [doc?.messages, doc?.history, doc?.chat_history];

  for (const list of listCandidates) {
    if (!Array.isArray(list) || list.length === 0) {
      continue;
    }

    for (let i = list.length - 1; i >= 0; i -= 1) {
      const nested = extractMessageTextFromItem(list[i]);
      if (nested) {
        return nested;
      }
    }
  }

  return '';
}

async function fetchLatestChatsFromMongo(limit) {
  const mongoConn = mongoose.connection;
  if (!mongoConn?.db || !mongoConn?.client) {
    throw new Error('MongoDB connection is not available.');
  }

  const targetDbName =
    process.env.MONGO_CHAT_DB_NAME ||
    process.env.MONGO_DB_NAME ||
    'whatsapp_ai_db';
  const targetCollectionName =
    process.env.MONGO_CHAT_COLLECTION_NAME || 'n8n_chat_histories';

  const db = mongoConn.client.db(targetDbName);
  const collection = db.collection(targetCollectionName);

  const pipeline = [
    {
      $addFields: {
        _sessionId: {
          $ifNull: ['$sessionId', '$session_id'],
        },
        _sortAt: {
          $ifNull: ['$updatedAt', { $ifNull: ['$createdAt', '$_id'] }],
        },
      },
    },
    {
      $match: {
        _sessionId: { $exists: true, $ne: null },
      },
    },
    {
      $sort: {
        _sortAt: -1,
      },
    },
    {
      $group: {
        _id: '$_sessionId',
        doc: { $first: '$$ROOT' },
      },
    },
    {
      $limit: limit,
    },
  ];

  const grouped = await collection.aggregate(pipeline).toArray();
  return grouped.map((entry) => entry.doc);
}

async function fetchPatientsByWaIds(normalizedPhones) {
  if (!normalizedPhones.length) {
    return new Map();
  }

  const pool = getSupabasePool();
  const tableName = process.env.SUPABASE_PATIENTS_TABLE || 'potansiyel_hastalar';
  let columns = schemaCache.get(tableName);

  if (!columns) {
    const columnQuery = `
      select column_name
      from information_schema.columns
      where table_schema = 'public'
        and table_name = $1
    `;
    const columnRows = await pool.query(columnQuery, [tableName]);
    columns = new Set(columnRows.rows.map((row) => row.column_name));
    schemaCache.set(tableName, columns);
  }

  const phoneCandidates = [
    'wa_id',
    'telefon_numarasi',
    'telefon',
    'phone',
    'phone_number',
    'whatsapp',
    'whatsapp_number',
  ];
  const fullNameCandidates = ['ad_soyad', 'adsoyad', 'full_name', 'name'];
  const firstNameCandidates = ['hasta_adi', 'isim', 'ad', 'first_name', 'firstname'];
  const lastNameCandidates = ['hasta_soyadi', 'soyisim', 'soyad', 'last_name', 'lastname'];

  const phoneColumn = phoneCandidates.find((col) => columns.has(col));
  const fullNameColumn = fullNameCandidates.find((col) => columns.has(col));
  const firstNameColumn = firstNameCandidates.find((col) => columns.has(col));
  const lastNameColumn = lastNameCandidates.find((col) => columns.has(col));

  if (!phoneColumn) {
    console.warn('⚠️ Supabase hastalar table has no supported phone column.');
    return new Map();
  }

  const escapedPhoneColumn = `"${phoneColumn.replace(/"/g, '""')}"`;
  const escapedFullNameColumn = fullNameColumn ? `"${fullNameColumn.replace(/"/g, '""')}"` : null;
  const escapedFirstNameColumn = firstNameColumn ? `"${firstNameColumn.replace(/"/g, '""')}"` : null;
  const escapedLastNameColumn = lastNameColumn ? `"${lastNameColumn.replace(/"/g, '""')}"` : null;

  let nameSelect = 'null::text as hasta_adi';
  if (escapedFirstNameColumn && escapedLastNameColumn) {
    nameSelect = `nullif(trim(concat_ws(' ', coalesce(${escapedFirstNameColumn}::text, ''), coalesce(${escapedLastNameColumn}::text, ''))), '') as hasta_adi`;
  } else if (escapedFirstNameColumn) {
    nameSelect = `${escapedFirstNameColumn}::text as hasta_adi`;
  } else if (escapedFullNameColumn) {
    nameSelect = `${escapedFullNameColumn}::text as hasta_adi`;
  }

  const safeTable = `"${tableName.replace(/"/g, '""')}"`;
  const query = `
    select ${escapedPhoneColumn} as wa_id
      , ${nameSelect}
    from ${safeTable}
    where regexp_replace(coalesce(${escapedPhoneColumn}::text, ''), '\\D', '', 'g') = any($1::text[])
  `;

  const { rows } = await pool.query(query, [normalizedPhones]);

  const patientMap = new Map();
  for (const row of rows) {
    patientMap.set(normalizePhone(row.wa_id), {
      wa_id: row.wa_id,
      hasta_adi: row.hasta_adi,
    });
  }

  return patientMap;
}

export async function getAdminChatConversations(limit = 100) {
  const safeLimit = Number.isFinite(limit) ? Math.max(1, Math.min(limit, 500)) : 100;
  const mongoChats = await fetchLatestChatsFromMongo(safeLimit);

  const normalizedPhones = [...new Set(mongoChats.map((chat) => normalizePhone(chat._sessionId)).filter(Boolean))];
  const patientsByPhone = await fetchPatientsByWaIds(normalizedPhones);

  return mongoChats.map((chat) => {
    const normalizedSession = normalizePhone(chat._sessionId);
    const patient = patientsByPhone.get(normalizedSession);

    return {
      wa_id: patient?.wa_id || toReadablePhone(chat._sessionId),
      hasta_adi: patient?.hasta_adi || null,
      last_message: extractLastMessage(chat),
    };
  });
}
