export const DEFAULT_AGENTOS_BASE = "http://127.0.0.1:8000";

const BLOCKED_HOSTS = new Set(["os.agno.com", "os-api.agno.com"]);

export class AgentOsError extends Error {
  readonly status: number;

  constructor(status = 0) {
    super("Failed to load");
    this.name = "AgentOsError";
    this.status = status;
  }
}

export type AgentOsClient = {
  base: string;
  get(path: string): Promise<unknown>;
  post(path: string): Promise<unknown>;
  postJson(path: string, body: unknown): Promise<unknown>;
  postForm(path: string, form: FormData): Promise<unknown>;
  patchJson(path: string, body: unknown): Promise<unknown>;
  delete(path: string): Promise<unknown>;
};

type ProcessEnv = { env?: Record<string, string | undefined> };

function processEnvValue(): string | undefined {
  const processLike = (globalThis as { process?: ProcessEnv }).process;
  return processLike?.env?.VITE_AGENTOS_URL;
}

export function resolveAgentOsBase(processValue?: string, viteValue?: string): string {
  const chosen = processValue?.trim() ? processValue : viteValue;
  const base = (chosen ?? "").trim().replace(/\/$/, "") || DEFAULT_AGENTOS_BASE;
  let host = "";
  try {
    host = new URL(base).host;
  } catch {
    throw new Error("AgentOS 基址无效");
  }
  if (BLOCKED_HOSTS.has(host)) {
    throw new Error("操作台只使用本机 AgentOS");
  }
  return base;
}

function joinUrl(base: string, path: string): string {
  const suffix = path.startsWith("/") ? path : `/${path}`;
  return `${base}${suffix}`;
}

async function request(base: string, path: string, init: RequestInit): Promise<unknown> {
  const url = joinUrl(base, path);
  const host = new URL(url).host;
  if (BLOCKED_HOSTS.has(host)) {
    throw new Error("操作台只使用本机 AgentOS");
  }
  const response = await fetch(url, { ...init, credentials: "omit" });
  if (!response.ok) {
    throw new AgentOsError(response.status);
  }
  if (response.status === 204) {
    return null;
  }
  const text = await response.text();
  if (!text) {
    return null;
  }
  return JSON.parse(text) as unknown;
}

export function createClient(base = resolveAgentOsBase(processEnvValue(), import.meta.env.VITE_AGENTOS_URL)): AgentOsClient {
  return {
    base,
    get(path) {
      return request(base, path, { method: "GET" });
    },
    post(path) {
      return request(base, path, { method: "POST" });
    },
    postJson(path, body) {
      return request(base, path, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
    },
    postForm(path, form) {
      return request(base, path, { method: "POST", body: form });
    },
    patchJson(path, body) {
      return request(base, path, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
    },
    delete(path) {
      return request(base, path, { method: "DELETE" });
    },
  };
}
