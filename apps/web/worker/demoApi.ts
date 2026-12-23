// The Demo text-to-image API used by the predefined "Demo" model.
// It does not call any image provider: it answers with one of a few bundled sample images,
// so it costs nothing to run and needs no API key. Ported from the old painting-droid-edge Vercel project.

export type RateLimiter = {
  limit: (options: { key: string }) => Promise<{ success: boolean }>;
};

export const demoApiPath = "/api/generate";

// Any origin may call the API: the desktop app and self-hosted (Docker) builds call it from elsewhere.
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept",
  "Access-Control-Max-Age": "86400",
};

const textResponse = (body: string, status: number, headers: Record<string, string> = {}) =>
  new Response(body, { status, headers: { ...corsHeaders, "Content-Type": "text/plain; charset=utf-8", ...headers } });

export const arrayBufferToBase64 = (buffer: ArrayBuffer) => {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
};

export const createDemoApiHandler = (options: { images: ArrayBuffer[]; random?: () => number }) => {
  const { images, random = Math.random } = options;
  const encodedImages: (string | undefined)[] = [];
  const getImage = (index: number) => {
    encodedImages[index] ??= arrayBufferToBase64(images[index]);
    return encodedImages[index];
  };

  return async (request: Request, rateLimiter: RateLimiter | undefined) => {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    if (request.method !== "POST") {
      return textResponse("Method not allowed", 405, { Allow: "POST, OPTIONS" });
    }

    // Same limit as the old API: 5 requests per client IP every 10 seconds (set in wrangler.jsonc).
    // The binding is missing only when the Worker runs without it (e.g. an unconfigured environment); the API
    // serves bundled images, so it stays available rather than failing every request.
    if (rateLimiter) {
      const key = request.headers.get("cf-connecting-ip") ?? "unknown";
      const { success } = await rateLimiter.limit({ key });
      if (!success) {
        return textResponse("Rate limit exceeded", 429, { "Retry-After": "10" });
      }
    }

    const index = Math.min(Math.floor(random() * images.length), images.length - 1);
    return new Response(JSON.stringify({ artifacts: [{ base64: getImage(index) }] }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
  };
};
