import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import { ApiHeader } from '@nestjs/swagger';
import type { Request } from 'express';
import { z } from 'zod';
import { ProblemError } from './problem.ts';

const NAME = 'Idempotency-Key';
const Key = z.uuid();

const fromHeader = createParamDecorator((_: unknown, context: ExecutionContext) => {
  const key = Key.safeParse(context.switchToHttp().getRequest<Request>().header(NAME));
  if (!key.success) throw new ProblemError(400, 'validation_failed', `The header ${NAME} needs a UUID`);
  return key.data;
});

const documented = ApiHeader({
  name: NAME,
  required: true,
  description: 'Made once per intention of the user and reused for every retry of it',
  schema: { type: 'string', format: 'uuid' },
});

/** The key every writing request carries (ADR-0005 point 3), validated and written into the contract. */
export const IdempotencyKey = (): ParameterDecorator => (target, method, index) => {
  fromHeader()(target, method, index);
  if (method === undefined) throw new Error('IdempotencyKey belongs to a method of a controller');
  const descriptor = Object.getOwnPropertyDescriptor(target, method);
  if (descriptor) documented(target, method, descriptor);
};
