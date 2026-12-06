import { tableSyntax, type SqlDatabase } from "./database.ts";
import { z } from "zod";
import { answerSchema, type Answer } from "./answer.ts";

const turnSchema = z.object({
  id: z.uuid(),
  conversationId: z.uuid(),
  sourceId: z.uuid().nullable(),
  modelId: z.string().nullable(),
  useLibrary: z.union([z.literal(0), z.literal(1)]).transform(Boolean),
  question: z.string(),
  status: z.enum(["pending", "answered", "failed"]),
  attempt: z.number(),
  answer: z.string().nullable().transform((encoded) => encoded === null ? null : answerSchema.parse(JSON.parse(encoded))),
  failure: z.enum(["provider", "timeout", "invalid-answer", "context-limit", "reading-unavailable"]).nullable(),
});
const sourceSchema = z.object({ id: z.uuid(), title: z.string(), filename: z.string().nullable() });
const takeawaySchema = z.object({ id: z.uuid(), text: z.string() });

export type Turn = z.infer<typeof turnSchema>;
export type Source = z.infer<typeof sourceSchema>;
type ItsFailure = NonNullable<Turn["failure"]>;
type TurnInput = Pick<Turn, "id" | "conversationId" | "sourceId" | "question"> & { modelId?: string | null; useLibrary?: boolean };

export async function createDiscussionRepository(db: SqlDatabase) {
  const { strict, insertionOrder } = tableSyntax(db);
  await db.exec(`
    CREATE TABLE IF NOT EXISTS reading_sources (
      ${insertionOrder}
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL REFERENCES conversations(id),
      title TEXT NOT NULL,
      filename TEXT,
      UNIQUE (conversation_id, id)
    )${strict};
    CREATE TABLE IF NOT EXISTS question_turns (
      ${insertionOrder}
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL REFERENCES conversations(id),
      source_id TEXT,
      question TEXT NOT NULL,
      model_id TEXT,
      use_library INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL CHECK (status IN ('pending', 'answered', 'failed')),
      attempt INTEGER NOT NULL,
      deadline ${db.dialect === "sqlite" ? "INTEGER" : "BIGINT"} NOT NULL,
      answer TEXT,
      failure TEXT,
      FOREIGN KEY (conversation_id, source_id) REFERENCES reading_sources(conversation_id, id)
    )${strict};
    CREATE TABLE IF NOT EXISTS conversation_models (
      conversation_id TEXT PRIMARY KEY NOT NULL REFERENCES conversations(id),
      model_id TEXT
    )${strict};
    CREATE INDEX IF NOT EXISTS question_turns_conversation ON question_turns(conversation_id);
    CREATE TABLE IF NOT EXISTS conversation_takeaways (
      ${insertionOrder}
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL REFERENCES conversations(id),
      text TEXT NOT NULL
    )${strict};
    CREATE INDEX IF NOT EXISTS takeaways_conversation ON conversation_takeaways(conversation_id);
  `);
  if (db.dialect === "postgres") {
    await db.exec("ALTER TABLE question_turns ADD COLUMN IF NOT EXISTS model_id TEXT");
    await db.exec("ALTER TABLE question_turns ADD COLUMN IF NOT EXISTS use_library INTEGER NOT NULL DEFAULT 1");
  } else if (!(await db.statement("PRAGMA table_info(question_turns)").all()).some((column) => column.name === "model_id")) {
    await db.exec("ALTER TABLE question_turns ADD COLUMN model_id TEXT");
  }
  if (db.dialect === "sqlite" &&
      !(await db.statement("PRAGMA table_info(question_turns)").all()).some((column) => column.name === "use_library")) {
    await db.exec("ALTER TABLE question_turns ADD COLUMN use_library INTEGER NOT NULL DEFAULT 1");
  }
  const readModel = db.statement('SELECT model_id AS "modelId" FROM conversation_models WHERE conversation_id = ?');
  const writeModel = db.statement(`
    INSERT INTO conversation_models (conversation_id, model_id) VALUES (?, ?)
    ON CONFLICT (conversation_id) DO UPDATE SET model_id = excluded.model_id
  `);
  const turnColumns = 'id, conversation_id AS "conversationId", source_id AS "sourceId", model_id AS "modelId", use_library AS "useLibrary", question, status, attempt, answer, failure';
  const listTurns = db.statement(`SELECT ${turnColumns} FROM question_turns WHERE conversation_id = ? ORDER BY ${db.orderColumn}`);
  const findTurn = db.statement(`SELECT ${turnColumns} FROM question_turns WHERE conversation_id = ? AND id = ?`);
  const insertTurn = db.statement(`
    INSERT INTO question_turns(id, conversation_id, source_id, question, model_id, use_library, status, attempt, deadline)
    VALUES (?, ?, ?, ?, ?, ?, 'pending', 1, ?) ON CONFLICT(id) DO NOTHING RETURNING ${turnColumns}
  `);
  const expireTurns = db.statement(`
    UPDATE question_turns SET status = 'failed', failure = 'timeout'
    WHERE conversation_id = ? AND status = 'pending' AND deadline <= ?
  `);
  const retryTurn = db.statement(`
    UPDATE question_turns SET status = 'pending', failure = NULL, attempt = attempt + 1, deadline = ?, model_id = COALESCE(model_id, ?)
    WHERE conversation_id = ? AND id = ? AND attempt = ? AND status = 'failed' RETURNING ${turnColumns}
  `);
  const finishTurn = db.statement(`
    UPDATE question_turns SET status = ?, answer = ?, failure = ?
    WHERE conversation_id = ? AND id = ? AND attempt = ? AND status = 'pending'
  `);
  const priorTurns = db.statement(`
    SELECT ${turnColumns} FROM question_turns
    WHERE conversation_id = ? AND source_id IS NOT DISTINCT FROM ? AND status = 'answered'
      AND ${db.orderColumn} < (SELECT ${db.orderColumn} FROM question_turns WHERE id = ?)
    ORDER BY ${db.orderColumn} DESC LIMIT 6
  `);
  const insertSource = db.statement(`
    INSERT INTO reading_sources(id, conversation_id, title, filename) VALUES (?, ?, ?, ?)
    ON CONFLICT(id) DO NOTHING
  `);
  const findSource = db.statement("SELECT id, title, filename FROM reading_sources WHERE conversation_id = ? AND id = ?");
  const listSources = db.statement(`SELECT id, title, filename FROM reading_sources WHERE conversation_id = ? ORDER BY ${db.orderColumn}`);
  const insertTakeaway = db.statement("INSERT INTO conversation_takeaways(id, conversation_id, text) VALUES (?, ?, ?) ON CONFLICT(id) DO NOTHING");
  const findTakeaway = db.statement("SELECT id, text FROM conversation_takeaways WHERE conversation_id = ? AND id = ?");
  const listTakeaways = db.statement(`SELECT id, text FROM conversation_takeaways WHERE conversation_id = ? ORDER BY ${db.orderColumn}`);
  function optionalTurn(row: unknown) {
    return row === undefined ? undefined : turnSchema.parse(row);
  }

  return {
    async conversationModel(conversationId: string) {
      return z.string().nullable().parse((await readModel.get(conversationId))?.modelId ?? null);
    },
    async setConversationModel(conversationId: string, id: string | null) {
      await writeModel.run(conversationId, id);
    },
    async listTurns(conversationId: string) {
      await expireTurns.run(conversationId, Date.now());
      return (await listTurns.all(conversationId)).map((row) => turnSchema.parse(row));
    },
    findTurn: async (conversationId: string, id: string) => optionalTurn(await findTurn.get(conversationId, id)),
    async startTurn(input: TurnInput, deadline: number) {
      return optionalTurn(await insertTurn.get(input.id, input.conversationId, input.sourceId, input.question, input.modelId ?? null, input.useLibrary === false ? 0 : 1, deadline));
    },
    async retryTurn(conversationId: string, id: string, attempt: number, deadline: number, modelId: string | null = null) {
      await expireTurns.run(conversationId, Date.now());
      return optionalTurn(await retryTurn.get(deadline, modelId, conversationId, id, attempt));
    },
    async finishTurn(turn: Turn, outcome: Answer | ItsFailure) {
      const failure = typeof outcome === "string" ? outcome : null;
      await finishTurn.run(failure ? "failed" : "answered", failure ? null : JSON.stringify(outcome),
        failure, turn.conversationId, turn.id, turn.attempt);
    },
    priorTurns: async (turn: Turn) => (await priorTurns.all(turn.conversationId, turn.sourceId, turn.id)).map((row) => turnSchema.parse(row)),
    listSources: async (conversationId: string) => (await listSources.all(conversationId)).map((row) => sourceSchema.parse(row)),
    async findSource(conversationId: string, id: string) {
      const row = await findSource.get(conversationId, id);
      return row === undefined ? undefined : sourceSchema.parse(row);
    },
    async createSource(conversationId: string, source: Source) {
      await insertSource.run(source.id, conversationId, source.title, source.filename);
      const row = await findSource.get(conversationId, source.id);
      return row === undefined ? undefined : sourceSchema.parse(row);
    },
    listTakeaways: async (conversationId: string) => (await listTakeaways.all(conversationId)).map((row) => takeawaySchema.parse(row)),
    async createTakeaway(conversationId: string, id: string, text: string) {
      await insertTakeaway.run(id, conversationId, text);
      const row = await findTakeaway.get(conversationId, id);
      return row === undefined ? undefined : takeawaySchema.parse(row);
    },
  };
}

export type DiscussionRepository = Awaited<ReturnType<typeof createDiscussionRepository>>;
