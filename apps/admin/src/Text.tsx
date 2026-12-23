import { Fragment, type ReactNode } from 'react';
import texts from './texts.ar.json';

type Props = { id: keyof typeof texts; values?: Record<string, ReactNode> };

/** A text of the interface, with values in the places the translation gives them. */
export function Text({ id, values = {} }: Props) {
  const parts = texts[id].split(/\{(\w+)\}/);
  // Every second part is the name of a value. The browser keeps a number or a code in its own
  // order inside the Arabic sentence.
  return parts.map((part, index) =>
    index % 2 ? <bdi key={part}>{values[part]}</bdi> : <Fragment key={part}>{part}</Fragment>,
  );
}
