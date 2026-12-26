import { Fragment, type ReactNode } from 'react';
import texts from './texts.ar.json';

type Props<Id extends string> = {
  id: Id;
  values?: Record<string, ReactNode>;
  /** Of several sentences the first one is bold. The text stays in one piece for a screen reader. */
  titled?: boolean;
};

/** The two ways to say the texts of one file. An application with texts of its own calls it once. */
export function textsFrom<Id extends string>(all: Record<Id, string>) {
  return {
    /** A text of the interface, with values in the places the translation gives them. */
    Text({ id, values = {}, titled = false }: Props<Id>) {
      const [, title, rest] = (titled && /^([^.]+\.)( .+)$/s.exec(all[id])) || [];
      if (!title || !rest) return withValues(all[id], values);
      return (
        <>
          <strong>{withValues(title, values)}</strong>
          {withValues(rest, values)}
        </>
      );
    },
    /** The same text where only letters are allowed, such as the name for a screen reader. */
    textOf: (id: Id, values: Record<string, string | number> = {}): string =>
      all[id].replace(/\{(\w+)\}/g, (_, name: string) => String(values[name])),
  };
}

export type TextId = keyof typeof texts;
export const { Text, textOf } = textsFrom<TextId>(texts);

function withValues(text: string, values: Record<string, ReactNode>) {
  // Every second part is the name of a value. The browser keeps a number or a code in its own
  // order inside the Arabic sentence.
  return text.split(/\{(\w+)\}/).map((part, index) =>
    // By its place, because two parts can be the same, such as a space.
    index % 2 ? (
      <bdi key={`${index} ${part}`}>{values[part]}</bdi>
    ) : (
      <Fragment key={`${index}`}>{part}</Fragment>
    ),
  );
}
