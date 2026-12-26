import { createApp } from './app.ts';
import { requiredSetting } from './environment.ts';

const app = await createApp();
// Only this computer: NestJS listens on every network by default, and nothing here is meant for one yet.
await app.listen(Number(requiredSetting('SERVER_PORT')), '127.0.0.1');
