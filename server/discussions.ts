import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { answerSchema, type Answer } from "./answer.ts";

const turnSchema = z.object({
  id: z.uuid(),
  conversationId: z.uuid(),
  sourceId: z.uuid().nullable(),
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
type TurnInput = Pick<Turn, "id" | "conversationId" | "sourceId" | "question">;

export function createDiscussionRepository(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS reading_sources (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL REFERENCES conversations(id),
      title TEXT NOT NULL,
      filename TEXT,
      UNIQUE (conversation_id, id)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS question_turns (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL REFERENCES conversations(id),
      source_id TEXT,
      question TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('pending', 'answered', 'failed')),
      attempt INTEGER NOT NULL,
      deadline INTEGER NOT NULL,
      answer TEXT,
      failure TEXT,
      FOREIGN KEY (conversation_id, source_id) REFERENCES reading_sources(conversation_id, id)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS question_turns_conversation ON question_turns(conversation_id);
    CREATE TABLE IF NOT EXISTS conversation_takeaways (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL REFERENCES conversations(id),
      text TEXT NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS takeaways_conversation ON conversation_takeaways(conversation_id);
  `);
  const turnColumns = "id, conversation_id AS conversationId, source_id AS sourceId, question, status, attempt, answer, failure";
  const listTurns = db.prepare(`SELECT ${turnColumns} FROM question_turns WHERE conversation_id = ? ORDER BY rowid`);
  const findTurn = db.prepare(`SELECT ${turnColumns} FROM question_turns WHERE conversation_id = ? AND id = ?`);
  const insertTurn = db.prepare(`
    INSERT INTO question_turns(id, conversation_id, source_id, question, status, attempt, deadline)
    VALUES (?, ?, ?, ?, 'pending', 1, ?) ON CONFLICT(id) DO NOTHING RETURNING ${turnColumns}
  `);
  const expireTurns = db.prepare(`
    UPDATE question_turns SET status = 'failed', failure = 'timeout'
    WHERE conversation_id = ? AND status = 'pending' AND deadline <= ?
  `);
  const retryTurn = db.prepare(`
    UPDATE question_turns SET status = 'pending', failure = NULL, attempt = attempt + 1, deadline = ?
    WHERE conversation_id = ? AND id = ? AND attempt = ? AND status = 'failed' RETURNING ${turnColumns}
  `);
  const finishTurn = db.prepare(`
    UPDATE question_turns SET status = ?, answer = ?, failure = ?
    WHERE conversation_id = ? AND id = ? AND attempt = ? AND status = 'pending'
  `);
  const priorTurns = db.prepare(`
    SELECT ${turnColumns} FROM question_turns
    WHERE conversation_id = ? AND source_id IS ? AND status = 'answered'
      AND rowid < (SELECT rowid FROM question_turns WHERE id = ?)
    ORDER BY rowid DESC LIMIT 6
  `);
  const insertSource = db.prepare(`
    INSERT INTO reading_sources(id, conversation_id, title, filename) VALUES (?, ?, ?, ?)
    ON CONFLICT(id) DO NOTHING
  `);
  const findSource = db.prepare("SELECT id, title, filename FROM reading_sources WHERE conversation_id = ? AND id = ?");
  const listSources = db.prepare("SELECT id, title, filename FROM reading_sources WHERE conversation_id = ? ORDER BY rowid");
  const insertTakeaway = db.prepare("INSERT INTO conversation_takeaways(id, conversation_id, text) VALUES (?, ?, ?) ON CONFLICT(id) DO NOTHING");
  const findTakeaway = db.prepare("SELECT id, text FROM conversation_takeaways WHERE conversation_id = ? AND id = ?");
  const listTakeaways = db.prepare("SELECT id, text FROM conversation_takeaways WHERE conversation_id = ? ORDER BY rowid");
  function optionalTurn(row: unknown) {
    return row === undefined ? undefined : turnSchema.parse(row);
  }

  return {
    listTurns(conversationId: string) {
      expireTurns.run(conversationId, Date.now());
      return listTurns.all(conversationId).map((row) => turnSchema.parse(row));
    },
    findTurn: (conversationId: string, id: string) => optionalTurn(findTurn.get(conversationId, id)),
    startTurn(input: TurnInput, deadline: number) {
      return optionalTurn(insertTurn.get(input.id, input.conversationId, input.sourceId, input.question, deadline));
    },
    retryTurn(conversationId: string, id: string, attempt: number, deadline: number) {
      expireTurns.run(conversationId, Date.now());
      return optionalTurn(retryTurn.get(deadline, conversationId, id, attempt));
    },
    finishTurn(turn: Turn, outcome: Answer | ItsFailure) {
      const failure = typeof outcome === "string" ? outcome : null;
      finishTurn.run(failure ? "failed" : "answered", failure ? null : JSON.stringify(outcome),
        failure, turn.conversationId, turn.id, turn.attempt);
    },
    priorTurns: (turn: Turn) => priorTurns.all(turn.conversationId, turn.sourceId, turn.id).map((row) => turnSchema.parse(row)),
    listSources: (conversationId: string) => listSources.all(conversationId).map((row) => sourceSchema.parse(row)),
    findSource(conversationId: string, id: string) {
      const row = findSource.get(conversationId, id);
      return row === undefined ? undefined : sourceSchema.parse(row);
    },
    createSource(conversationId: string, source: Source) {
      insertSource.run(source.id, conversationId, source.title, source.filename);
      const row = findSource.get(conversationId, source.id);
      return row === undefined ? undefined : sourceSchema.parse(row);
    },
    listTakeaways: (conversationId: string) => listTakeaways.all(conversationId).map((row) => takeawaySchema.parse(row)),
    createTakeaway(conversationId: string, id: string, text: string) {
      insertTakeaway.run(id, conversationId, text);
      const row = findTakeaway.get(conversationId, id);
      return row === undefined ? undefined : takeawaySchema.parse(row);
    },
  };
}

export type DiscussionRepository = ReturnType<typeof createDiscussionRepository>;
