import { Buffer } from "node:buffer";
import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import type { ReadingBlobs } from "./readings.ts";

export function s3ReadingBlobs({ endpoint, bucket, accessKeyId, secretAccessKey }: {
  endpoint: string; bucket: string; accessKeyId: string; secretAccessKey: string;
}) {
  const client = new S3Client({
    endpoint, region: "us-east-1", forcePathStyle: true,
    credentials: { accessKeyId, secretAccessKey },
    requestChecksumCalculation: "WHEN_REQUIRED",
  });
  const key = (id: string) => `readings/${id}.lab-reading`;
  async function readBytes(id: string) {
    const object = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key(id) }));
    if (!object.Body) throw new Error("Reading blob is missing");
    return Buffer.from(await object.Body.transformToByteArray());
  }
  const blobs: ReadingBlobs = {
    async put(id, text) {
      const bytes = Buffer.from(text, "utf8");
      try {
        await client.send(new PutObjectCommand({
          Bucket: bucket, Key: key(id), Body: bytes, ContentType: "text/plain; charset=utf-8", IfNoneMatch: "*",
        }));
        return true;
      } catch (error) {
        if (!(error instanceof Error) || error.name !== "PreconditionFailed") throw error;
        return (await readBytes(id)).equals(bytes);
      }
    },
    read: async (id) => (await readBytes(id)).toString("utf8"),
  };
  return { blobs, close: () => client.destroy() };
}
