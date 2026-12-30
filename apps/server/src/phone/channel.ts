import { Injectable, Logger } from '@nestjs/common';
import { inDevelopment } from '../environment.ts';

/** The two apps on phones. */
export type PhoneApp = 'customer' | 'captain';
/** And the page of the shops that top captains up (S-020). */
export type App = PhoneApp | 'agent';

/**
 * How a code reaches a phone. The real way is not chosen yet (Q-07); it becomes a third kind here.
 * SIGN_IN_CODES says which one: `terminal` writes the code where `pnpm start` runs, and `off` sends
 * nothing, so nobody new comes in.
 */
@Injectable()
export class CodeChannel {
  readonly #kind: 'terminal' | 'off';

  constructor() {
    const kind = process.env.SIGN_IN_CODES || (inDevelopment() ? 'terminal' : undefined);
    if (kind !== 'terminal' && kind !== 'off') {
      throw new Error('SIGN_IN_CODES is missing. It is `off` while no real channel for the codes exists.');
    }
    if (kind === 'terminal' && !inDevelopment()) {
      throw new Error(
        'SIGN_IN_CODES is `terminal`: whoever reads the terminal of this server could enter any account. Only a server in development may write codes there.',
      );
    }
    this.#kind = kind;
    if (kind === 'off') new Logger('CodeChannel').warn('SIGN_IN_CODES is off: nobody gets a code');
  }

  get works(): boolean {
    return this.#kind !== 'off';
  }

  async send(number: string, app: App, code: string): Promise<void> {
    // Not through the logger, whose lines never hold a number or a code.
    if (this.#kind === 'terminal') process.stdout.write(`Code for ${number} in the ${app} app: ${code}\n`);
  }
}
