export type IconName =
  | "home"
  | "primitives"
  | "chat"
  | "studio"
  | "company"
  | "manage"
  | "observability"
  | "sessions"
  | "traces"
  | "metrics"
  | "features"
  | "learning"
  | "memory"
  | "evaluation"
  | "knowledge"
  | "files"
  | "approvals"
  | "scheduler"
  | "queue"
  | "settings"
  | "ask"
  | "help"
  | "search"
  | "chevron"
  | "refresh"
  | "user"
  | "plus"
  | "paperclip"
  | "send";

export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 16 16" aria-hidden="true">
      <IconPath name={name} />
    </svg>
  );
}

function IconPath({ name }: { name: IconName }) {
  switch (name) {
    case "home":
      return <path d="M3 7.2 8 3l5 4.2V13H3Z" />;
    case "primitives":
      return (
        <>
          <rect x="2.5" y="2.5" width="4.2" height="4.2" rx="1" />
          <rect x="9.3" y="2.5" width="4.2" height="4.2" rx="1" />
          <rect x="2.5" y="9.3" width="4.2" height="4.2" rx="1" />
          <rect x="9.3" y="9.3" width="4.2" height="4.2" rx="1" />
        </>
      );
    case "chat":
      return <path d="M3 3.5h10v7H6.2L3 12.8Z" />;
    case "studio":
      return (
        <>
          <rect x="2.5" y="2.5" width="4.5" height="6" rx="1" />
          <rect x="9" y="2.5" width="4.5" height="3.2" rx="1" />
          <rect x="9" y="7.3" width="4.5" height="6.2" rx="1" />
          <rect x="2.5" y="10.2" width="4.5" height="3.3" rx="1" />
        </>
      );
    case "company":
      return <path d="M3 13.5V6.5L8 3l5 3.5v7H3Z M6.5 13.5v-3h3v3" />;
    case "manage":
      return <path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11M5 4.5v.1M8 8v.1M11 11.5v.1" />;
    case "observability":
      return <path d="M2 11.5 5.2 7l2.3 2.4L11 4.5 14 8" />;
    case "sessions":
      return <path d="M6 4.2v7.6L12.2 8Z" />;
    case "traces":
      return <path d="M3 4h10M3 8h10M3 12h6" />;
    case "metrics":
      return <path d="M3 12.5V8M6.5 12.5V5M10 12.5V7M13.5 12.5V3.5" />;
    case "features":
      return <path d="M8 2.8 9.4 6h3.4L10.2 8.2l1.1 3.4L8 9.6 4.7 11.6 5.8 8.2 3.2 6h3.4Z" />;
    case "learning":
      return <path d="M8 3.2a4.8 4.8 0 1 1-3.2 8.3L3 12.8l1.3-1.8A4.8 4.8 0 0 1 8 3.2Z" />;
    case "memory":
      return <path d="M4 4.5h8v7H4ZM6 4.5V3.2h4v1.3" />;
    case "evaluation":
      return <path d="M3.5 8.2 6.4 11 12.5 4.8" />;
    case "knowledge":
      return <path d="M3.5 3.2h4.2v9.6H3.5ZM8.3 3.2h4.2v9.6H8.3" />;
    case "files":
      return <path d="M3 4.2h3.2L7.4 6H13v6.8H3Z" />;
    case "approvals":
      return <path d="M8 2.8 12.5 4.5v3.6c0 2.6-1.8 4.2-4.5 5.1-2.7-.9-4.5-2.5-4.5-5.1V4.5Z" />;
    case "scheduler":
      return (
        <>
          <rect x="2.8" y="3.5" width="10.4" height="9.2" rx="1.2" />
          <path d="M2.8 6.5h10.4M5.2 2.8v1.8M10.8 2.8v1.8" />
        </>
      );
    case "queue":
      return <path d="M3 4.2h10M3 8h10M3 11.8h10" />;
    case "settings":
      return (
        <>
          <circle cx="8" cy="8" r="2" />
          <path d="M8 2.6v1.6M8 11.8v1.6M2.6 8h1.6M11.8 8h1.6M4.2 4.2l1.1 1.1M10.7 10.7l1.1 1.1M11.8 4.2 10.7 5.3M5.3 10.7 4.2 11.8" />
        </>
      );
    case "ask":
      return <path d="M3 3.2h10v6.6H6.4L3 12.2Z" />;
    case "help":
      return (
        <>
          <circle cx="8" cy="8" r="5.2" />
          <path d="M6.4 6.4a1.6 1.6 0 1 1 2.4 1.4c-.5.3-.8.7-.8 1.3M8 11.2v.2" />
        </>
      );
    case "search":
      return (
        <>
          <circle cx="7" cy="7" r="3.4" />
          <path d="M9.6 9.6 13 13" />
        </>
      );
    case "chevron":
      return <path d="M4.5 6.2 8 9.8l3.5-3.6" />;
    case "refresh":
      return <path d="M12.5 8A4.5 4.5 0 1 1 8 3.5h2.2M10.2 2.2 11.6 3.5 10.2 4.8" />;
    case "user":
      return (
        <>
          <circle cx="8" cy="5.4" r="2.1" />
          <path d="M3.6 13.2c.7-2.2 2.3-3.3 4.4-3.3s3.7 1.1 4.4 3.3" />
        </>
      );
    case "plus":
      return <path d="M8 3.2v9.6M3.2 8h9.6" />;
    case "paperclip":
      return <path d="M10.4 4.4 6.2 8.6a2.1 2.1 0 0 0 3 3l4.3-4.3a3 3 0 0 0-4.3-4.3L4.8 7.4" />;
    case "send":
      return (
        <>
          <path d="M2.6 8.4 13.4 3.2 8.4 13.4 7.1 8.9Z" />
          <path d="M7.1 8.9 13.4 3.2" />
        </>
      );
    default:
      return null;
  }
}
