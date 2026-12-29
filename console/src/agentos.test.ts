import { afterEach, describe, expect, it, vi } from "vitest";
import { createClient, DEFAULT_AGENTOS_BASE, resolveAgentOsBase } from "./agentos";

type Env = Record<string, string | undefined>;

function env(): Env | undefined {
  return (globalThis as { process?: { env?: Env } }).process?.env;
}

afterEach(() => {
  const values = env();
  if (values) {
    delete values.VITE_AGENTOS_URL;
  }
  vi.unstubAllGlobals();
});

describe("AgentOS base", () => {
  it("defaults to the local API", () => {
    expect(resolveAgentOsBase(undefined, undefined)).toBe(DEFAULT_AGENTOS_BASE);
    expect(createClient(resolveAgentOsBase(undefined, undefined)).base).toBe("http://127.0.0.1:8000");
  });

  it("sends later requests to the configured base", async () => {
    const values = env();
    if (values) {
      values.VITE_AGENTOS_URL = "http://127.0.0.1:9100";
    }
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const client = createClient();
    await client.get("/config");

    expect(client.base).toBe("http://127.0.0.1:9100");
    expect(fetchMock).toHaveBeenCalledWith(
      "http://127.0.0.1:9100/config",
      expect.objectContaining({ method: "GET" }),
    );
  });
});
