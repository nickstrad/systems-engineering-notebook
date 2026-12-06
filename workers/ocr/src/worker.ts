import { DurableObject } from "cloudflare:workers";
import { routeRender } from "./gateway.ts";
import { port, renderPath, response } from "./protocol.ts";

interface Bindings {
  OCR_CONTAINER: DurableObjectNamespace<OcrContainer>;
  OCR_RENDER_SECRET: string;
}

export class OcrContainer extends DurableObject<Bindings> {
  private starting?: Promise<void>;

  private async ready() {
    const container = this.ctx.container;
    if (!container) throw new Error("Missing OCR container");
    if (!container.running) {
      container.start({ image: container.images.base, enableInternet: false });
    }
    await container.setInactivityTimeout(120_000);
    const endpoint = container.getTcpPort(port);
    const deadline = Date.now() + 12_000;
    while (Date.now() < deadline) {
      try {
        const health = await endpoint.fetch("http://container/health", { signal: AbortSignal.timeout(500) });
        await health.body?.cancel();
        if (health.ok) return;
      } catch {
        // A started container may still be opening its port.
      }
      await scheduler.wait(200);
    }
    throw new Error("OCR container did not become ready");
  }

  async fetch(request: Request) {
    if (new URL(request.url).pathname !== renderPath || request.method !== "POST") return response(404);
    this.starting ??= this.ready().finally(() => { this.starting = undefined; });
    try {
      await this.starting;
      return await this.ctx.container!.getTcpPort(port).fetch(request);
    } catch {
      return response(503);
    }
  }
}

export default {
  fetch(request: Request, env: Bindings) {
    return routeRender(request, env.OCR_RENDER_SECRET, (input) => env.OCR_CONTAINER.getByName("renderer").fetch(input));
  },
};
