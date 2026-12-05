import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { z } from "zod";

export const conversationId = z.uuid();
export const conversationTitle = z.string().trim().min(1).max(120);

const conversationRecord = z.object({
  id: conversationId,
  title: conversationTitle,
  createdAt: z.iso.datetime(),
});

export type ConversationRecord = z.infer<typeof conversationRecord>;

export interface ConversationRepository {
  list(): ConversationRecord[];
  find(id: string): ConversationRecord | undefined;
  create(conversation: ConversationRecord): ConversationRecord;
}

export function openConversationRepository(path: string) {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const database = new DatabaseSync(path);
  try {
    database.exec(`
      PRAGMA foreign_keys = ON;
      PRAGMA busy_timeout = 5000;
      CREATE TABLE IF NOT EXISTS conversations (
        id TEXT PRIMARY KEY NOT NULL,
        title TEXT NOT NULL,
        created_at TEXT NOT NULL
      ) STRICT;
    `);

    const fields = "id, title, created_at AS createdAt";
    const find = database.prepare(`SELECT ${fields} FROM conversations WHERE id = ?`);
    const list = database.prepare(`SELECT ${fields} FROM conversations ORDER BY created_at DESC, rowid DESC`);
    const insert = database.prepare(`
      INSERT INTO conversations (id, title, created_at) VALUES (?, ?, ?)
      ON CONFLICT (id) DO NOTHING
      RETURNING ${fields}
    `);

    const repository: ConversationRepository = {
      list: () => list.all().map((row) => conversationRecord.parse(row)),
      find: (id) => {
        const row = find.get(id);
        return row === undefined ? undefined : conversationRecord.parse(row);
      },
      create: ({ id, title, createdAt }) => conversationRecord.parse(
        insert.get(id, title, createdAt) ?? find.get(id),
      ),
    };

    return { database, repository, close: () => database.close() };
  } catch (error) {
    database.close();
    throw error;
  }
}
