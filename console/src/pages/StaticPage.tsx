export function StaticPage({ title, body }: { title: string; body: string }) {
  return (
    <section className="settings-page" aria-label={title}>
      <h2>{title}</h2>
      <p>{body}</p>
    </section>
  );
}
