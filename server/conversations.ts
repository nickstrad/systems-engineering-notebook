import { z } from "zod";
import { sqliteConnection, tableSyntax, type SqlDatabase } from "./database.ts";

export const conversationId = z.uuid();
export const conversationTitle = z.string().trim().min(1).max(120);

const conversationRecord = z.object({
  id: conversationId,
  title: conversationTitle,
  createdAt: z.iso.datetime(),
});

export type ConversationRecord = z.infer<typeof conversationRecord>;

export interface ConversationRepository {
  list(): Promise<ConversationRecord[]>;
  find(id: string): Promise<ConversationRecord | undefined>;
  create(conversation: ConversationRecord): Promise<ConversationRecord>;
}

export async function createConversationRepository(db: SqlDatabase): Promise<ConversationRepository> {
  const { strict, insertionOrder } = tableSyntax(db);
  await db.exec(`
    CREATE TABLE IF NOT EXISTS conversations (
      ${insertionOrder}
      id TEXT PRIMARY KEY NOT NULL,
      title TEXT NOT NULL,
      created_at TEXT NOT NULL
    )${strict};
  `);
  const fields = 'id, title, created_at AS "createdAt"';
  const find = db.statement(`SELECT ${fields} FROM conversations WHERE id = ?`);
  const list = db.statement(`SELECT ${fields} FROM conversations ORDER BY created_at DESC, ${db.orderColumn} DESC`);
  const insert = db.statement(`
    INSERT INTO conversations (id, title, created_at) VALUES (?, ?, ?)
    ON CONFLICT (id) DO NOTHING RETURNING ${fields}
  `);
  return {
    list: async () => (await list.all()).map((row) => conversationRecord.parse(row)),
    find: async (id) => {
      const row = await find.get(id);
      return row === undefined ? undefined : conversationRecord.parse(row);
    },
    create: async ({ id, title, createdAt }) => conversationRecord.parse(
      await insert.get(id, title, createdAt) ?? await find.get(id),
    ),
  };
}

export async function openConversationRepository(path: string) {
  const connection = sqliteConnection(path);
  try {
    const repository = await createConversationRepository(connection.sql);
    return { connection, database: connection.native, repository, close: connection.close };
  } catch (error) {
    await connection.close();
    throw error;
  }
}
