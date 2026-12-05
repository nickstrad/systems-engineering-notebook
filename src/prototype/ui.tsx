import type { FormEvent, ReactNode } from "react";

export function go(path: string) {
  location.hash = path;
}

export function Action({ to, children }: { to: string; children: ReactNode }) {
  return <a className="button primary" href={`#${to}`}>{children}</a>;
}

export function Heading({ title, children }: { title: string; children?: ReactNode }) {
  return <header className="view-heading"><h1>{title}</h1>{children && <p>{children}</p>}</header>;
}

export function Panel({ title, children }: { title: string; children: ReactNode }) {
  return <section className="panel"><h2>{title}</h2>{children}</section>;
}

export function readForm(event: FormEvent<HTMLFormElement>) {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  return (field: string) => String(data.get(field) ?? "").trim();
}

export function download(name: string, contents: unknown) {
  const blob = new Blob([JSON.stringify(contents, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function EventList({ events }: { events: readonly string[] }) {
  return <ol className="event-list">{events.map((event, index) => <li key={index}>{event}</li>)}</ol>;
}
