import type { NestExpressApplication } from '@nestjs/platform-express';
import express from 'express';
import { PayloadTooLargeException } from '@nestjs/common';

// Must precede Nest's default parser. Contract limit stays 200,000 UTF-8 bytes;
// transport allows bounded JSON-envelope/escaping overhead. Other routes unchanged.
export function installVisualBodyParser(app: NestExpressApplication) {
  const parser = express.json({ limit: 220000, strict: true, inflate: false });
  // Nest detects existing parsers by function name, even when path-scoped.
  // A named wrapper prevents it from skipping its default global JSON parser.
  app.use(
    '/api/v1/admin/cms/visual',
    function visualJson(
      req: express.Request,
      res: express.Response,
      next: express.NextFunction,
    ) {
      res.setHeader('Cache-Control', 'no-store');
      parser(req, res, next);
    },
  );
  app.use(
    '/api/v1/admin/cms/visual',
    (
      error: { type?: string },
      _req: express.Request,
      _res: express.Response,
      next: express.NextFunction,
    ) => {
      next(
        error?.type === 'entity.too.large'
          ? new PayloadTooLargeException('Visual request exceeds 220,000 bytes')
          : error,
      );
    },
  );
}
