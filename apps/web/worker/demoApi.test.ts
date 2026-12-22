import { describe, expect, test, vi } from "vitest";
import { arrayBufferToBase64, createDemoApiHandler, type RateLimiter } from "./demoApi";

const toArrayBuffer = (text: string) => new TextEncoder().encode(text).buffer as ArrayBuffer;
const images = [toArrayBuffer("first"), toArrayBuffer("second")];

const post = (headers: Record<string, string> = {}) =>
  new Request("https://paintingdroid.com/api/generate", {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": "203.0.113.7", ...headers },
    body: JSON.stringify({ prompt: "a cat", size: { width: 1024, height: 1024 } }),
  });

const allowAll: RateLimiter = { limit: async () => ({ success: true }) };

describe("demo API", () => {
  test("returns a bundled image as base64 in the shape the Demo model reads", async () => {
    const handler = createDemoApiHandler({ images, random: () => 0.99 });

    const response = await handler(post(), allowAll);

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/json");
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
    expect(await response.json()).toEqual({ artifacts: [{ base64: btoa("second") }] });
  });

  test("answers the CORS preflight", async () => {
    const handler = createDemoApiHandler({ images });

    const response = await handler(
      new Request("https://paintingdroid.com/api/generate", { method: "OPTIONS" }),
      allowAll,
    );

    expect(response.status).toBe(204);
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
    expect(response.headers.get("access-control-allow-headers")).toContain("Content-Type");
  });

  test("rejects methods other than POST", async () => {
    const handler = createDemoApiHandler({ images });

    const response = await handler(new Request("https://paintingdroid.com/api/generate"), allowAll);

    expect(response.status).toBe(405);
  });

  test("limits requests by client IP", async () => {
    const handler = createDemoApiHandler({ images });
    const limit = vi.fn(async () => ({ success: false }));

    const response = await handler(post(), { limit });

    expect(limit).toHaveBeenCalledWith({ key: "203.0.113.7" });
    expect(response.status).toBe(429);
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
  });

  test("still serves images when no rate limiter is bound", async () => {
    const handler = createDemoApiHandler({ images, random: () => 0 });

    const response = await handler(post(), undefined);

    expect(response.status).toBe(200);
  });
});

test("arrayBufferToBase64 matches btoa for data larger than one chunk", () => {
  const bytes = new Uint8Array(100_000).map((_, i) => (i * 31) % 256);

  expect(arrayBufferToBase64(bytes.buffer)).toBe(btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join("")));
});
