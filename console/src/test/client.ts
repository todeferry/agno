import type { AgentOsClient } from "../agentos";

export type Call = {
  method: string;
  url: string;
  json?: unknown;
  form?: Record<string, string>;
};

export function recordingClient(
  base: string,
  handler: (call: Call) => unknown,
): { client: AgentOsClient; calls: Call[] } {
  const calls: Call[] = [];
  const client: AgentOsClient = {
    base,
    async get(path) {
      const call: Call = { method: "GET", url: base + path };
      calls.push(call);
      return handler(call);
    },
    async post(path) {
      const call: Call = { method: "POST", url: base + path };
      calls.push(call);
      return handler(call);
    },
    async postJson(path, body) {
      const call: Call = { method: "POST", url: base + path, json: body };
      calls.push(call);
      return handler(call);
    },
    async postForm(path, form) {
      const formRecord: Record<string, string> = {};
      form.forEach((value, key) => {
        formRecord[key] = String(value);
      });
      const call: Call = { method: "POST", url: base + path, form: formRecord };
      calls.push(call);
      return handler(call);
    },
    async patchJson(path, body) {
      const call: Call = { method: "PATCH", url: base + path, json: body };
      calls.push(call);
      return handler(call);
    },
    async delete(path) {
      const call: Call = { method: "DELETE", url: base + path };
      calls.push(call);
      return handler(call);
    },
  };
  return { client, calls };
}

export function pathname(url: string): string {
  return new URL(url).pathname;
}
