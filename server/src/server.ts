import http from 'http';
import { env } from './config/env';
import { createApp } from './app';
import { attachSocketGateway } from './realtime/gateway';
import { startScheduledJobs } from './jobs/reminders';

const app = createApp();
const httpServer = http.createServer(app);
attachSocketGateway(httpServer);
startScheduledJobs();

httpServer.listen(env.port, () => {
  console.log(`QuestBoard API + Socket.IO listening on http://localhost:${env.port}`);
});
