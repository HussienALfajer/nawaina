import { Fragment, type ReactNode } from 'react';
import texts from './texts.ar.json';

type Props = {
  id: keyof typeof texts;
  values?: Record<string, ReactNode>;
  /** Of several sentences the first one is bold. The text stays in one piece for a screen reader. */
  titled?: boolean;
};

/** A text of the interface, with values in the places the translation gives them. */
export function Text({ id, values = {}, titled = false }: Props) {
  const [, title, rest] = (titled && /^([^.]+\.)( .+)$/s.exec(texts[id])) || [];
  if (!title || !rest) return withValues(texts[id], values);
  return (
    <>
      <strong>{withValues(title, values)}</strong>
      {withValues(rest, values)}
    </>
  );
}

function withValues(text: string, values: Record<string, ReactNode>) {
  // Every second part is the name of a value. The browser keeps a number or a code in its own
  // order inside the Arabic sentence.
  return text
    .split(/\{(\w+)\}/)
    .map((part, index) =>
      index % 2 ? <bdi key={part}>{values[part]}</bdi> : <Fragment key={part}>{part}</Fragment>,
    );
}
