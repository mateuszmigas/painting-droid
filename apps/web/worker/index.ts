// Cloudflare Worker for paintingdroid.com (see wrangler.jsonc at the repo root).
// Static assets are served by Cloudflare before this script runs; only /api/* (run_worker_first)
// and requests that match no asset reach it.
import image1 from "./demo-images/image-1.png";
import image2 from "./demo-images/image-2.png";
import image3 from "./demo-images/image-3.png";
import { createDemoApiHandler, demoApiPath, type RateLimiter } from "./demoApi";

type Env = {
  ASSETS: { fetch: (request: Request) => Promise<Response> };
  DEMO_API_RATE_LIMITER?: RateLimiter;
};

const handleDemoApi = createDemoApiHandler({ images: [image1, image2, image3] });

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);

    if (pathname === demoApiPath) {
      return handleDemoApi(request, env.DEMO_API_RATE_LIMITER);
    }

    if (pathname.startsWith("/api/")) {
      return new Response("Not found", { status: 404 });
    }

    return env.ASSETS.fetch(request);
  },
};
