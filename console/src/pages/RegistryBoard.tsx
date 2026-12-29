import { useState } from "react";
import { recordTitle } from "../records";

const GROUPS = [
  { title: "Models", types: ["model"] },
  { title: "Tools", types: ["tool", "function"] },
  { title: "Databases", types: ["db"] },
  { title: "Knowledge", types: ["knowledge"] },
  { title: "Learning", types: ["learning"] },
];

export function RegistryBoard({ records }: { records: Record<string, unknown>[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const used = new Set(GROUPS.flatMap((group) => group.types));
  const extra = records.filter((record) => typeof record.type === "string" && !used.has(record.type));
  const groups = extra.length > 0 ? [...GROUPS, { title: "Other", types: [...new Set(extra.map((record) => String(record.type)))] }] : GROUPS;

  return (
    <section className="registry-board" aria-label="Registry">
      {groups.map((group) => {
        const items = records.filter((record) => group.types.includes(String(record.type ?? "")));
        return (
          <section key={group.title}>
            <h2>{group.title}</h2>
            {items.length === 0 ? <p className="muted">No records</p> : (
              <ul>
                {items.map((record) => {
                  const name = recordTitle(record);
                  const key = `${group.title}:${name}`;
                  return (
                    <li key={key}>
                      <strong>{name}</strong>
                      <button type="button" aria-expanded={open === key} onClick={() => setOpen((current) => current === key ? null : key)}>
                        See details
                      </button>
                      {open === key ? <pre>{JSON.stringify(record.metadata ?? {}, null, 2)}</pre> : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        );
      })}
    </section>
  );
}
