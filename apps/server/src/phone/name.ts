import { z } from 'zod';

/** Printed on seats and tickets later, so nothing that breaks a line or turns the writing around. */
export const Name = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .regex(/^[^\p{Cc}\p{Cs}\u200e\u200f\u202a-\u202e\u2066-\u2069]*$/u, 'Letters only');
