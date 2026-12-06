import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { setTimeout } from "node:timers/promises";
import { chromium, expect, type APIRequestContext } from "@playwright/test";
import { createServer } from "node:net";
import { once } from "node:events";
import { signInOwner, testOwner } from "./e2e/support/owner.ts";

const project = `lab-r4-smoke-${process.pid}`;
const postgresPassword = randomBytes(24).toString("hex");
const accessKey = randomBytes(10).toString("hex");
const storagePassword = randomBytes(24).toString("hex");


function compose(args: string[], capture = false) {
  return execFileSync("docker", ["compose", "--env-file", "/dev/null", "-p", project, ...args], {
    env: {
      ...process.env,
      LAB_DOCKER_POSTGRES_PORT: "0",
      LAB_DOCKER_S3_PORT: "0",
      LAB_DOCKER_POSTGRES_PASSWORD: postgresPassword,
      LAB_DOCKER_S3_ACCESS_KEY_ID: accessKey,
      LAB_DOCKER_S3_SECRET_ACCESS_KEY: storagePassword,
    },
    stdio: capture ? ["ignore", "pipe", "inherit"] : "inherit",
    encoding: "utf8",
  });
}

function serviceAddress(service: string, port: string) {
  const address = compose(["port", service, port], true).trim();
  if (!/^127\.0\.0\.1:\d+$/.test(address)) throw new Error("Expected a loopback-only Docker port");
  return address;
}

async function startServices() {
  compose(["up", "-d", "--wait", "--pull", "never"]);
  const postgres = serviceAddress("postgres", "5432");
  const endpoint = `http://${serviceAddress("seaweedfs", "8333")}`;
  process.env.LAB_TEST_POSTGRES_URL = `postgres://engineering_lab:${postgresPassword}@${postgres}/engineering_lab`;
  process.env.LAB_TEST_S3_ENDPOINT = endpoint;
  for (let attempt = 0; attempt < 30; attempt++) {
    try {
      await fetch(endpoint, { signal: AbortSignal.timeout(1000) });
      return;
    } catch {
      await setTimeout(500);
    }
  }
  throw new Error("SeaweedFS did not start listening on its S3 port");
}

async function startApp(port?: number) {
  if (port === undefined) {
    const probe = createServer().listen(0, "127.0.0.1");
    await once(probe, "listening");
    const address = probe.address();
    assert.ok(address && typeof address !== "string");
    port = address.port;
    const closed = once(probe, "close");
    probe.close();
    await closed;
  }

  const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "--webpack", "--hostname", "127.0.0.1", "--port", String(port)], {
    env: { ...process.env, LAB_TEST_MODE: "1", LAB_NEXT_BUILD_DIR: ".next-docker-smoke" },
    stdio: "inherit",
  });
  const finished = once(child, "exit");
  async function close() {
    child.kill();
    await finished;
  }
  const url = `http://127.0.0.1:${port}`;
  try {
    for (let attempt = 0; attempt < 60; attempt++) {
      if (child.exitCode !== null) break;
      const response = await fetch(url, { signal: AbortSignal.timeout(1_000) }).catch(() => undefined);
      if (response?.ok) return { port, url, close };
      await setTimeout(500);
    }
    throw new Error("The disposable Next.js server did not start.");
  } catch (error) {
    await close();
    throw error;
  }
}

function mutate(request: APIRequestContext, procedure: string, data: object) {
  return request.post(`/api/trpc/${procedure}`, { data });
}

Object.assign(process.env, {
  LAB_TEST_DATABASE: "postgres",
  LAB_TEST_BLOBS: "s3",
  LAB_TEST_S3_BUCKET: "engineering-lab-readings",
  LAB_TEST_S3_ACCESS_KEY_ID: accessKey,
  LAB_TEST_S3_SECRET_ACCESS_KEY: storagePassword,
  LAB_TEST_AUTH_SECRET: randomBytes(32).toString("hex"),
  LAB_TEST_OWNER_EMAIL: testOwner.email,
  LAB_TEST_OWNER_PASSWORD: testOwner.password,
});

let server: Awaited<ReturnType<typeof startApp>> | undefined;
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
try {
  await startServices();
  server = await startApp();
  const { url, port } = server;
  browser = await chromium.launch();
  const page = await browser.newPage({ baseURL: url });
  await page.goto("/#/local/workspace");
  await signInOwner(page);
  await page.getByLabel("Title").fill("Docker persistence smoke");
  await page.getByRole("button", { name: "Create conversation" }).click();
  await expect(page.getByRole("heading", { name: "Docker persistence smoke" })).toBeVisible();
  const threadUrl = page.url();
  const conversationId = threadUrl.split("/").at(-1)!;
  await page.getByText("Add a reading", { exact: true }).click();
  await page.getByLabel("Reading title").fill("Docker source");
  const sourceText = "A destination enforcing fencing checks the highest accepted token.";
  await page.getByLabel("Or upload a text or Markdown file").setInputFiles({
    name: "docker.md", mimeType: "text/markdown", buffer: Buffer.from(sourceText),
  });
  await page.getByRole("button", { name: "Save reading" }).click();
  const readingLink = page.getByRole("link", { name: "Docker source" });
  await expect(readingLink).toBeVisible();
  const readingId = new URL(await readingLink.getAttribute("href") ?? "", url).hash.split("reading=")[1];
  const reading = { conversationId, id: readingId, title: "Docker source", filename: "docker.md", text: sourceText };
  assert.equal((await mutate(page.request, "discussion.addReading", reading)).status(), 200);
  assert.equal((await mutate(page.request, "discussion.addReading", { ...reading, text: "Changed bytes" })).status(), 409);
  const racing = { ...reading, id: randomUUID(), title: "Concurrent source" };
  const writes = await Promise.all([
    mutate(page.request, "discussion.addReading", racing),
    mutate(page.request, "discussion.addReading", { ...racing, text: "Concurrent bytes" }),
  ]);
  assert.deepEqual(writes.map((response) => response.status()).sort(), [200, 409]);
  await page.getByLabel("Reading for this question").selectOption({ label: "Docker source" });
  await page.getByLabel("Question", { exact: true }).fill("What token does the destination check?");
  await page.getByRole("button", { name: "Ask question" }).click();
  await page.getByRole("link", { name: "Passage 1" }).click();
  await expect(page.locator("blockquote")).toHaveText(sourceText);
  const citationUrl = page.url();

  const item = { title: "Docker investigation", objective: "Test persistence", scope: "One item", initialDesign: "Initial design" };
  assert.equal((await mutate(page.request, "investigations.create", { conversationId, item })).status(), 200);
  const changes = await Promise.all(["First proposal", "Second proposal"].map((text) => mutate(
    page.request, "investigations.transition", { conversationId, revision: 1, command: { type: "propose", base: 1, text } },
  )));
  assert.deepEqual(changes.map((response) => response.status()).sort(), [200, 409]);

  await server.close();
  server = undefined;
  compose(["down"]);
  await startServices();
  server = await startApp(port);
  await page.goto(citationUrl);
  await expect(page.getByRole("heading", { name: "Docker persistence smoke" })).toBeVisible();
  await expect(page.locator("blockquote")).toHaveText(sourceText);
  const reopened = await browser.newPage({ baseURL: url });
  await reopened.goto(threadUrl);
  await signInOwner(reopened);
  await reopened.getByRole("link", { name: "Open engineering item" }).click();
  await expect(reopened.getByRole("heading", { name: "Docker investigation" })).toBeVisible();
  await expect(reopened.getByRole("heading", { name: "Proposal 1 · based on v1" })).toBeVisible();
  process.stdout.write("Docker app smoke passed: authenticated PostgreSQL state, conditional S3 writes, and durable reads after restart.\n");
} finally {
  await browser?.close();
  await server?.close();
  compose(["down", "--volumes"]);
}
