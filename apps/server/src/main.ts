import { createApp } from './app.ts';
import { requiredSetting } from './environment.ts';

const app = await createApp();
// Only this computer: there is no sign-in yet, and NestJS listens on every network by default.
await app.listen(Number(requiredSetting('SERVER_PORT')), '127.0.0.1');
