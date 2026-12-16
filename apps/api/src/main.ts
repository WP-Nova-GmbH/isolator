import 'reflect-metadata';
import { join } from 'node:path';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { servesWebApp } from './web-app';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const server = app.getHttpAdapter().getInstance();
  app.setGlobalPrefix('api');
  // Servers send their scans as text. See server-scans/script.ts.
  app.useBodyParser('text', { limit: '10mb' });
  // A chat about a draft carries the records the dialog loaded, which outgrow the default 100 kB
  // in a large Organization. See drafting/input.ts.
  app.useBodyParser('json', { limit: '2mb' });
  app.enableShutdownHooks();

  // The production image serves the web app from here, so it shares one address with the API.
  const webDir = process.env.WEB_DIR;
  if (webDir) {
    app.useStaticAssets(webDir);
    server.get(
      /.*/,
      (
        req: { path: string },
        res: { sendFile(path: string): void },
        next: () => void,
      ) => (servesWebApp(req.path) ? res.sendFile(join(webDir, 'index.html')) : next()),
    );
  }

  await app.listen(process.env.PORT ?? 3000);
}

void bootstrap();
