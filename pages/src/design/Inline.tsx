import type { ReactNode } from 'react';
import type { Rich } from './types';

// Tiny inline syntax for prose strings: `code`, **strong**, *em*,
// [text](https://url). Strong/em/link labels may nest the other marks. No
// raw HTML is ever interpreted, so authored text cannot inject markup.
const TOKEN =
  /`([^`]+)`|\*\*(.+?)\*\*|\*([^*\s](?:[^*]*[^*\s])?)\*|\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g;

export function Inline({ text }: { text: string }) {
  const parts: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(TOKEN)) {
    const [whole, code, strong, em, label, url] = match;
    if (match.index > last) parts.push(text.slice(last, match.index));
    const key = match.index;
    if (code !== undefined) parts.push(<code key={key}>{code}</code>);
    else if (strong !== undefined)
      parts.push(
        <strong key={key}>
          <Inline text={strong} />
        </strong>,
      );
    else if (em !== undefined)
      parts.push(
        <em key={key}>
          <Inline text={em} />
        </em>,
      );
    else
      parts.push(
        <a key={key} href={url} target="_blank" rel="noreferrer">
          <Inline text={label} />
        </a>,
      );
    last = match.index + whole.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts}</>;
}

/** Paragraphs and lists, as structured in the JSON (`Rich`). */
export function RichText({ body }: { body: Rich }) {
  return (
    <>
      {body.map((part, i) => {
        if (typeof part === 'string')
          return (
            <p key={i}>
              <Inline text={part} />
            </p>
          );
        const Tag = part.ordered ? 'ol' : 'ul';
        return (
          <Tag key={i}>
            {part.list.map((item, j) => (
              <li key={j}>
                <Inline text={item} />
              </li>
            ))}
          </Tag>
        );
      })}
    </>
  );
}
