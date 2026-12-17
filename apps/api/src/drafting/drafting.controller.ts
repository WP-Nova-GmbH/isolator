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
  /** True once the connection has closed, even before the handler ran. */
  readonly destroyed: boolean;
}

/** Aborts when the Member's connection closes, so a closed chat stops its request to Claude. */
function closing(res: Pick<StreamResponse, 'on' | 'destroyed'>): AbortSignal {
  const closed = new AbortController();
  res.on('close', () => closed.abort());
  // The Member can leave while the guard still checks them: the close has come and gone.
  if (res.destroyed) closed.abort();
  return closed.signal;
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

    for await (const event of this.drafting.reply(request, closing(res))) {
      res.write(`${JSON.stringify(event)}\n`);
    }
    res.end();
  }

  /** The answers a finished chat settled, for the draft's template. */
  @Post(':kind/answers')
  @HttpCode(200)
  answers(
    @Param('kind') kind: string,
    @Body() body: unknown,
    @Res({ passthrough: true }) res: Pick<StreamResponse, 'on' | 'destroyed'>,
  ) {
    return this.drafting.answers(kind, body, closing(res));
  }
}
