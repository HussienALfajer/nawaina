import { createApp } from './app.ts';
import { requiredSetting } from './environment.ts';

const app = await createApp();
// The mobile apps use a connection again for 15 seconds after an answer. Node closes it after 6, and a
// request that goes out at that moment is lost: a person with a working network then reads that Nawaina
// cannot be reached. So the server is never the first to close one.
app.getHttpServer().keepAliveTimeout = 60_000;
// Only this computer: NestJS listens on every network by default, and nothing here is meant for one yet.
await app.listen(Number(requiredSetting('SERVER_PORT')), '127.0.0.1');
