export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function listRecords(body: unknown): Record<string, unknown>[] {
  if (Array.isArray(body)) {
    return body.filter(isRecord);
  }
  if (!isRecord(body)) {
    return [];
  }
  for (const key of ["data", "items", "entries", "metrics"]) {
    if (Array.isArray(body[key])) {
      return body[key].filter(isRecord);
    }
  }
  return [body];
}

export function recordId(record: Record<string, unknown>): string {
  for (const key of ["id", "session_id", "trace_id", "memory_id", "routine_id"]) {
    const value = record[key];
    if (typeof value === "string" && value) {
      return value;
    }
  }
  return "";
}

export function recordTitle(record: Record<string, unknown>): string {
  for (const key of ["name", "session_name", "title", "memory", "id", "session_id", "trace_id"]) {
    const value = record[key];
    if (typeof value === "string" && value.trim()) {
      return value;
    }
  }
  return "Untitled";
}

export function collectStrings(value: unknown, out: string[] = [], depth = 0): string[] {
  if (depth > 5 || out.length > 80) {
    return out;
  }
  if (typeof value === "string") {
    if (value.trim()) {
      out.push(value);
    }
    return out;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      collectStrings(item, out, depth + 1);
    }
    return out;
  }
  if (isRecord(value)) {
    for (const item of Object.values(value)) {
      collectStrings(item, out, depth + 1);
    }
  }
  return out;
}

export type TargetKind = "agent" | "team" | "workflow";

export type Target = {
  id: string;
  name: string;
  kind: TargetKind;
  model?: string;
  description?: string;
};

export function targetsFrom(body: unknown, kind: TargetKind): Target[] {
  return listRecords(body).flatMap((record) => {
    const id = typeof record.id === "string" ? record.id : "";
    if (!id) {
      return [];
    }
    const name = typeof record.name === "string" && record.name.trim() ? record.name : id;
    const modelRecord = isRecord(record.model) ? record.model : null;
    const model = typeof record.model === "string" ? record.model : typeof modelRecord?.id === "string" ? modelRecord.id : undefined;
    const description = typeof record.description === "string" && record.description.trim() ? record.description : undefined;
    return [{ id, name, kind, model, description }];
  });
}

export function isEngineer(target: Target): boolean {
  return target.id.toLowerCase().includes("engineer") || /\bengineer\b/i.test(target.name);
}

export function readRun(body: unknown): { text: string; sessionId?: string } {
  if (!isRecord(body)) {
    return { text: "" };
  }
  const content = body.content;
  const text = typeof content === "string" ? content : content == null ? "" : JSON.stringify(content);
  const sessionId = typeof body.session_id === "string" ? body.session_id : undefined;
  return { text, sessionId };
}
