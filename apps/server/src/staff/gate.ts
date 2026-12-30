import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  Inject,
  Injectable,
  SetMetadata,
  UseGuards,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { Database } from '../database/database.ts';
import { ProblemError } from '../http/problem.ts';
import { writeLog } from './audit-log.ts';
import { type Permission, permissionsOf } from './roles.ts';
import { type Person, Sessions } from './sessions.ts';

export const ByItself = z
  .enum(['true'])
  .optional()
  .describe('The page asks by itself, which is no use of the session.');

/** The prefix makes the browser refuse it from any other address and without `Secure`. */
const COOKIE = '__Host-nawaina-staff';
const FLAGS = 'Path=/; HttpOnly; Secure; SameSite=Strict';
/** The server ends a session by its use. This only outlives the browser, for the page that was open. */
const KEPT_SECONDS = 30 * 24 * 60 * 60;

export const tokenIn = (request: Request): string | undefined => {
  for (const part of (request.headers.cookie ?? '').split(';')) {
    const [name, value] = part.split('=');
    if (name?.trim() === COOKIE) return value?.trim() || undefined;
  }
  return undefined;
};

export const giveCookie = (response: Response, token: string): void => {
  response.setHeader('Set-Cookie', `${COOKIE}=${token}; ${FLAGS}; Max-Age=${KEPT_SECONDS}`);
};
export const takeCookie = (response: Response): void => {
  response.setHeader('Set-Cookie', `${COOKIE}=; ${FLAGS}; Max-Age=0`);
};

const PERMISSION = 'nawaina:permission';
type StaffRequest = Request & { staff?: Person };

@Injectable()
class StaffGate implements CanActivate {
  readonly #sessions: Sessions;
  readonly #database: Database;
  readonly #reflector: Reflector;

  constructor(
    @Inject(Sessions) sessions: Sessions,
    @Inject(Database) database: Database,
    @Inject(Reflector) reflector: Reflector,
  ) {
    this.#sessions = sessions;
    this.#database = database;
    this.#reflector = reflector;
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<StaffRequest>();
    const person = await this.#sessions.use(tokenIn(request), {
      isByItself: request.query.byItself === 'true',
    });
    const permissions = this.#reflector.get<Permission[] | undefined>(PERMISSION, context.getHandler());
    const [permission] = permissions ?? [];
    const has = permission && (await permissionsOf(this.#database, person.role));
    if (has && !permissions?.some((one) => has.includes(one))) {
      await writeLog(this.#database, { action: 'refused', permission, staffId: person.id, channel: 'panel' });
      throw new ProblemError(403, 'not_allowed', `The role ${person.role} may not ${permission}`);
    }
    request.staff = person;
    return true;
  }
}

/** Only with a session, and with one of these permissions where any is named. A refusal leaves a line in the log. */
export const StaffOnly =
  (...permissions: Permission[]): MethodDecorator =>
  (target, method, descriptor) => {
    if (permissions.length) SetMetadata(PERMISSION, permissions)(target, method, descriptor);
    UseGuards(StaffGate)(target, method, descriptor);
  };

/** Who sends the request, behind `StaffOnly`. */
export const Staff = createParamDecorator((_: unknown, context: ExecutionContext): Person => {
  const { staff } = context.switchToHttp().getRequest<StaffRequest>();
  if (!staff) throw new Error('@Staff() needs @StaffOnly() on the same method');
  return staff;
});
