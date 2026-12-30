import { textsFrom } from '@nawaina/web';
import texts from './texts.ar.json';

export type TextId = keyof typeof texts;
/** The texts of this page. What all applications say alike is in @nawaina/web. */
export const { Text, textOf } = textsFrom<TextId>(texts);
