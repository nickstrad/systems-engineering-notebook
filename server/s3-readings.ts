import { Buffer } from "node:buffer";
import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { textReadingBlobs, type ByteBlobs } from "./readings.ts";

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
  const bytes: ByteBlobs = {
    async put(id, payload, contentType) {
      try {
        await client.send(new PutObjectCommand({
          Bucket: bucket, Key: key(id), Body: payload, ContentType: contentType, IfNoneMatch: "*",
        }));
        return true;
      } catch (error) {
        if (!(error instanceof Error) || error.name !== "PreconditionFailed") throw error;
        return (await readBytes(id)).equals(payload);
      }
    },
    read: readBytes,
  };
  return { blobs: textReadingBlobs(bytes), bytes, close: () => client.destroy() };
}
