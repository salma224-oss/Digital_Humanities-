import { v4 as uuidv4 } from 'uuid';
import { query } from '../db/index.js';

const defaultSettings = {
  allowAnnotations: true,
  allowStudentsToSeeEachOther: true,
  mapStyle: 'light',
  showTimeline: true,
  showGraph: true,
};

function buildSessionCode() {
  return uuidv4().split('-')[0].toUpperCase();
}

function buildSessionParticipant(payload = {}) {
  return {
    id: payload.id || `user-${uuidv4().slice(0, 8)}`,
    username: payload.username || 'Participant',
    role: payload.role || 'student',
    joinedAt: payload.joinedAt || new Date().toISOString(),
  };
}

function normalizeStoredSettings(settings = {}) {
  const uiSource =
    settings.ui && typeof settings.ui === 'object' && !Array.isArray(settings.ui)
      ? settings.ui
      : settings;

  return {
    joinCode: settings.joinCode || null,
    professorName: settings.professorName || 'Professor',
    participants: Array.isArray(settings.participants)
      ? settings.participants.map((participant) => buildSessionParticipant(participant))
      : [],
    ui: {
      ...defaultSettings,
      ...uiSource,
    },
  };
}

function normalizeSessionRow(row) {
  const storedSettings = normalizeStoredSettings(row.settings || {});
  const sessionCode = storedSettings.joinCode || String(row.id).split('-')[0].toUpperCase();
  const professorId = row.professor_id || `prof-${String(row.id).split('-')[0]}`;

  return {
    id: sessionCode,
    dbId: row.id,
    name: row.name,
    description: row.description || '',
    professorId,
    professorName: storedSettings.professorName,
    status: row.status || 'active',
    settings: storedSettings.ui,
    participants: storedSettings.participants,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    expiresAt: row.expires_at,
  };
}

async function findSessionRow(sessionId) {
  const result = await query(
    `SELECT *
     FROM sessions
     WHERE settings->>'joinCode' = $1
        OR id::text = $1
        OR UPPER(SPLIT_PART(id::text, '-', 1)) = UPPER($1)
     ORDER BY created_at DESC
     LIMIT 1`,
    [sessionId]
  );

  return result.rows[0] || null;
}

async function generateUniqueSessionCode() {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const candidate = buildSessionCode();
    const existing = await query(
      `SELECT 1
       FROM sessions
       WHERE settings->>'joinCode' = $1
       LIMIT 1`,
      [candidate]
    );

    if (existing.rows.length === 0) {
      return candidate;
    }
  }

  throw new Error('Unable to generate a unique session code.');
}

export async function listSessions() {
  const result = await query(
    `SELECT *
     FROM sessions
     ORDER BY created_at DESC`
  );

  return result.rows.map(normalizeSessionRow);
}

export async function createSession(payload) {
  const professorId = payload.professorId || null;
  const professorName = payload.professorName || 'Professor';
  const joinCode = await generateUniqueSessionCode();
  const settings = {
    joinCode,
    professorName,
    participants: [
      buildSessionParticipant({
        id: professorId || `prof-${uuidv4().slice(0, 8)}`,
        username: professorName,
        role: 'professor',
      }),
    ],
    ui: {
      ...defaultSettings,
      ...(payload.settings || {}),
    },
  };

  const result = await query(
    `INSERT INTO sessions (name, description, professor_id, settings, status, is_public)
     VALUES ($1, $2, $3, $4::jsonb, $5, $6)
     RETURNING *`,
    [
      payload.name,
      payload.description || '',
      professorId,
      JSON.stringify(settings),
      payload.status || 'active',
      false,
    ]
  );

  return normalizeSessionRow(result.rows[0]);
}

export async function getSession(sessionId) {
  const session = await findSessionRow(sessionId);
  return session ? normalizeSessionRow(session) : null;
}

export async function joinSession(sessionId, participant) {
  const sessionRow = await findSessionRow(sessionId);
  if (!sessionRow) {
    return null;
  }

  const session = normalizeSessionRow(sessionRow);
  const username = participant.username?.trim() || 'Participant';
  const role = participant.role || 'student';
  const existing = session.participants.find(
    (item) => item.username.toLowerCase() === username.toLowerCase() && item.role === role
  );

  const participants = existing
    ? session.participants
    : [
        ...session.participants,
        buildSessionParticipant({
          username,
          role,
        }),
      ];

  const settings = {
    joinCode: session.id,
    professorName: session.professorName,
    participants,
    ui: {
      ...defaultSettings,
      ...(session.settings || {}),
    },
  };

  const result = await query(
    `UPDATE sessions
     SET settings = $2::jsonb, updated_at = CURRENT_TIMESTAMP
     WHERE id = $1
     RETURNING *`,
    [session.dbId, JSON.stringify(settings)]
  );

  return normalizeSessionRow(result.rows[0]);
}

export async function updateSession(sessionId, patch) {
  const sessionRow = await findSessionRow(sessionId);
  if (!sessionRow) {
    return null;
  }

  const session = normalizeSessionRow(sessionRow);
  const mergedSettings = {
    ...session.settings,
    ...(patch.settings || {}),
  };

  const settings = {
    joinCode: session.id,
    professorName: patch.professorName || session.professorName,
    participants: Array.isArray(patch.participants) ? patch.participants : session.participants,
    ui: {
      ...defaultSettings,
      ...mergedSettings,
    },
  };

  const result = await query(
    `UPDATE sessions
     SET
       name = $2,
       description = $3,
       status = $4,
       settings = $5::jsonb,
       updated_at = CURRENT_TIMESTAMP
     WHERE id = $1
     RETURNING *`,
    [
      session.dbId,
      patch.name || session.name,
      patch.description ?? session.description,
      patch.status || session.status,
      JSON.stringify(settings),
    ]
  );

  return normalizeSessionRow(result.rows[0]);
}
