import { Body, Controller, Get, HttpCode, Inject, Param, Post, Res, UseGuards } from '@nestjs/common';
import { MemberGuard } from '../members/current-member';
import { DraftingService } from './drafting.service';

/** The parts of the HTTP response the chat writes its stream to. */
export interface StreamResponse {
  statusCode: number;
  setHeader(name: string, value: string): unknown;
  write(chunk: string): unknown;
  end(): unknown;
  on(event: 'close', listener: () => void): unknown;
}

// Posting is for Administrators and Editors, through MemberGuard, as for any change.
@Controller('drafting')
@UseGuards(MemberGuard)
export class DraftingController {
  constructor(@Inject(DraftingService) private readonly drafting: DraftingService) {}

  /** Whether Draft with Claude is offered. Never the key itself. */
  @Get()
  status() {
    return { chat: this.drafting.available() };
  }

  /**
   * Claude's next reply, as one JSON object per line: text pieces, then done or an error. Lines
   * are simpler to read from a POST than server-sent events.
   */
  @Post(':kind/chat')
  async chat(@Param('kind') kind: string, @Body() body: unknown, @Res() res: StreamResponse) {
    // Throws before anything is written, so a bad request is an ordinary error response.
    const request = this.drafting.chatRequest(kind, body);
    res.statusCode = 200;
    res.setHeader('content-type', 'application/x-ndjson; charset=utf-8');
    res.setHeader('cache-control', 'no-store');
    // Keeps nginx and similar proxies from holding the reply back until it is complete.
    res.setHeader('x-accel-buffering', 'no');

    // A Member who closes the chat stops the request to Claude too.
    const closed = new AbortController();
    res.on('close', () => closed.abort());
    for await (const event of this.drafting.reply(request, closed.signal)) {
      res.write(`${JSON.stringify(event)}\n`);
    }
    res.end();
  }

  /** The answers a finished chat settled, for the draft's template. */
  @Post(':kind/answers')
  @HttpCode(200)
  answers(@Param('kind') kind: string, @Body() body: unknown) {
    return this.drafting.answers(kind, body);
  }
}
