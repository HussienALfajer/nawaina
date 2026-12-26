import { basename, dirname } from 'node:path';
import { Controller, Get, Req, Res } from '@nestjs/common';
import { ApiExcludeEndpoint } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { requiredSetting } from '../environment.ts';
import { ProblemError } from '../http/problem.ts';

/** Our own map (ADR-0004), which a map library reads in parts. It holds nothing about anybody. */
@Controller('v1/map.pmtiles')
export class MapController {
  @Get()
  // A file and not an answer of the API, so the generated clients have nothing to do with it.
  @ApiExcludeEndpoint()
  read(@Req() request: Request, @Res() response: Response): Promise<void> {
    const folder = requiredSetting('MAP_FOLDER');
    // Asked for again, and not sent again while it is the same one.
    response.setHeader('Cache-Control', 'no-cache');
    return new Promise((done, fail) => {
      const options = {
        root: folder,
        cacheControl: false,
        dotfiles: 'allow',
        headers: { 'Content-Type': 'application/octet-stream' },
      } as const;
      response.sendFile('map.pmtiles', options, (error) => {
        // Whoever moves the map away does not wait for the rest of it.
        if (!error || response.headersSent || request.destroyed) return done();
        const missing = (error as NodeJS.ErrnoException).code === 'ENOENT';
        fail(
          missing
            ? new ProblemError(404, 'not_found', 'The map was not built. Run pnpm map:update')
            : new Error(`${basename(dirname(folder))}: ${error.message}`),
        );
      });
    });
  }
}
