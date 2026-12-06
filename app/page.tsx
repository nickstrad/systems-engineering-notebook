import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getWorkspace } from "../server/workspace";
import App from "../src/App";

export default async function Page() {
  const requestHeaders = await headers();
  if (!requestHeaders.has("cookie")) redirect("/sign-in");
  const { ownerAuth } = await getWorkspace();
  if (!await ownerAuth.ownerFrom(new Headers(requestHeaders))) redirect("/sign-in");
  return <App showDemo={process.env.NODE_ENV === "development" && process.env.VERCEL !== "1"} />;
}
