import { createServer, type RequestListener, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { gzipSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The network half of the guards. DNS is scripted, and connections that got
 * past it are handed to a local server standing in for the public internet.
 */

const net = vi.hoisted(() => ({
  answers: [] as { address: string; family: number }[][],
  lookups: [] as string[],
  port: 0,
}));

vi.mock("node:dns", () => ({
  lookup: (host: string, _options: unknown, callback: (e: Error | null, a: unknown[]) => void) => {
    net.lookups.push(host);
    callback(null, net.answers.length > 1 ? net.answers.shift()! : net.answers[0]);
  },
}));

vi.mock("node:http", async (original) => {
  const actual = await original<typeof import("node:http")>();
  type Lookup = (host: string, options: object, callback: (e: Error | null) => void) => void;
  return {
    ...actual,
    // Runs the real lookup hook, then swaps the vetted address for the local one.
    request: (url: URL, options: { lookup: Lookup }, done: () => void) =>
      actual.request(
        url,
        {
          ...options,
          port: net.port,
          lookup: (host, lookupOptions, callback) =>
            options.lookup(host, lookupOptions, (error) =>
              error
                ? callback(error, "", 0)
                : (callback as (e: null, a: unknown) => void)(null, [{ address: "127.0.0.1", family: 4 }]),
            ),
        },
        done,
      ),
  };
});

import { guardedFetch, resolveImageUrl } from "./fetch-image";

const PUBLIC = [{ address: "93.184.215.14", family: 4 }];
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

let server: Server;
let hits: string[];
let handler: RequestListener;

beforeEach(async () => {
  hits = [];
  net.lookups = [];
  net.answers = [PUBLIC];
  server = createServer((request, response) => {
    hits.push(request.url ?? "");
    handler(request, response);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  net.port = (server.address() as AddressInfo).port;
});

afterEach(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
});

describe("guardedFetch", () => {
  it("never connects when any answer for the host is private", async () => {
    net.answers = [[...PUBLIC, { address: "::ffff:a9fe:a9fe", family: 6 }]];
    const result = await guardedFetch("http://sneaky.example/", "*/*");
    expect(result).toMatchObject({ ok: false, code: "invalid" });
    expect(hits).toEqual([]);
  });

  it("resolves once per request, so a rebinding answer is never reached", async () => {
    net.answers = [PUBLIC, [{ address: "127.0.0.1", family: 4 }]];
    handler = (_request, response) => response.end("hello");
    const result = await guardedFetch("http://rebind.example/", "*/*");
    expect(result.ok).toBe(true);
    if (result.ok) result.response.body.destroy();
    expect(net.lookups).toEqual(["rebind.example"]);
  });

  it("re-checks every redirect", async () => {
    for (const location of [
      "http://169.254.169.254/latest/meta-data/",
      "http://[::ffff:7f00:1]/",
      "http://localhost/",
      "http://ok.example:5432/",
      "file:///etc/passwd",
    ]) {
      hits = [];
      handler = (_request, response) => response.writeHead(302, { location }).end();
      expect(await guardedFetch("http://ok.example/", "*/*"), location).toMatchObject({
        ok: false,
        code: "invalid",
      });
      expect(hits).toEqual(["/"]);
    }
  });

  it("gives up on a redirect loop", async () => {
    handler = (_request, response) => response.writeHead(302, { location: "/again" }).end();
    expect(await guardedFetch("http://ok.example/", "*/*")).toMatchObject({ ok: false, code: "fetch" });
    expect(hits).toHaveLength(4);
  });
});

describe("resolveImageUrl", () => {
  it("follows a compressed page to its picture", async () => {
    handler = (request, response) => {
      if (request.url === "/a.png") return response.writeHead(200, { "content-type": "image/png" }).end(PNG);
      response
        .writeHead(200, { "content-type": "text/html", "content-encoding": "gzip" })
        .end(gzipSync(`<meta property="og:image" content="/a.png">${" ".repeat(3_000_000)}`));
    };
    const result = await resolveImageUrl("http://ok.example/pin/1");
    expect(result).toMatchObject({ ok: true, image: { mime: "image/png", width: 1, height: 1 } });
  });

  it("refuses a picture that only fits while it is compressed", async () => {
    handler = (_request, response) =>
      response
        .writeHead(200, { "content-type": "image/png", "content-encoding": "gzip" })
        .end(gzipSync(Buffer.concat([PNG, Buffer.alloc(20_000_000)])));
    expect(await resolveImageUrl("http://ok.example/bomb.png")).toMatchObject({ ok: false, code: "too-large" });
  });
});
