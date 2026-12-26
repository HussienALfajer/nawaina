import { textsFrom } from '@nawaina/web';
import texts from './texts.ar.json';

export type TextId = keyof typeof texts;
export const isText = (id: string): id is TextId => Object.hasOwn(texts, id);
/** The texts of this panel. What all applications say alike is in @nawaina/web. */
export const { Text, textOf } = textsFrom<TextId>(texts);
