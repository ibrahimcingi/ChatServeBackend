import { getSupabasePool } from '../../database/supabase.js';

const DEFAULT_TABLE = process.env.SUPABASE_PATIENTS_TABLE || 'potansiyel_hastalar';
const HANDOFF_STATUS = 'insana_devredildi';
const IN_PROGRESS_STATUS = process.env.HUMAN_HANDOFF_IN_PROGRESS_STATUS || 'isleme_alindi';
const DEFAULT_INSTRUCTION_WEBHOOK =
  process.env.HUMAN_HANDOFF_N8N_WEBHOOK_URL ||
  process.env.N8N_WHATSAPP_WEBHOOK_URL ||
  '';

function serviceError(message, status = 500) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function toIsoString(value) {
  if (!value) {
    return null;
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

function mapRow(row) {
  return {
    id: row.id,
    ad: row.ad || null,
    soyad: row.soyad || null,
    hasta_adi: row.ad || null,
    hasta_soyadi: row.soyad || null,
    telefon_numarasi: row.telefon_numarasi || null,
    islem_durumu: row.islem_durumu || null,
    admin_bildirimi: row.admin_bildirimi || null,
    updated_at: toIsoString(row.updated_at),
  };
}

export async function getHumanHandoffList(limit = 100) {
  const safeLimit = Number.isFinite(limit) ? Math.max(1, Math.min(limit, 500)) : 100;
  const pool = getSupabasePool();
  const safeTable = `"${DEFAULT_TABLE.replace(/"/g, '""')}"`;

  const query = `
    select
      id,
      hasta_adi as ad,
      hasta_soyadi as soyad,
      telefon_numarasi,
      islem_durumu,
      admin_bildirimi,
      kayit_tarihi as updated_at
    from ${safeTable}
    where islem_durumu = $1
    order by kayit_tarihi desc nulls last
    limit $2
  `;

  const { rows } = await pool.query(query, [HANDOFF_STATUS, safeLimit]);
  return rows.map(mapRow);
}

async function sendInstructionToN8N(payload) {
  if (!DEFAULT_INSTRUCTION_WEBHOOK) {
    console.warn('⚠️ HUMAN_HANDOFF_N8N_WEBHOOK_URL is not set, instruction will only update DB status.');
    return;
  }

  const response = await fetch(DEFAULT_INSTRUCTION_WEBHOOK, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const responseText = await response.text();
  if (!response.ok) {
    throw serviceError(`Instruction webhook failed (${response.status}): ${responseText}`, 502);
  }
}

export async function submitHumanHandoffInstruction({ hedef_oturum_id, admin_talimati }) {
  const pool = getSupabasePool();
  const safeTable = `"${DEFAULT_TABLE.replace(/"/g, '""')}"`;
  const trimmedSession = String(hedef_oturum_id || '').trim();
  const trimmedInstruction = String(admin_talimati || '').trim();

  await sendInstructionToN8N({
    source: 'admin-human-handoff',
    hedef_oturum_id: trimmedSession,
    admin_talimati: trimmedInstruction,
    telefon_numarasi: trimmedSession,
    talimat: trimmedInstruction,
    createdAt: new Date().toISOString(),
  });

  const updateQuery = `
    update ${safeTable}
    set
      islem_durumu = $2,
      kayit_tarihi = now()
    where telefon_numarasi = $1
      and islem_durumu = $3
    returning id, telefon_numarasi
  `;
  const result = await pool.query(updateQuery, [trimmedSession, IN_PROGRESS_STATUS, HANDOFF_STATUS]);

  if (result.rowCount === 0) {
    throw serviceError('Kayit bulunamadi veya zaten panelden cikmis.', 404);
  }

  console.log('🧾 Human handoff instruction audit', {
    hedef_oturum_id: trimmedSession,
    affected_rows: result.rowCount,
  });

  return true;
}
