import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Headers,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Member, MemberGuard, type CurrentMember } from '../members/current-member';
import { SERVER_SCAN_SCRIPT } from './script';
import { ServerScansService } from './server-scans.service';

const bearer = (authorization: string | undefined) =>
  /^Bearer\s+(\S+)$/i.exec(authorization ?? '')?.[1];

/** What a server reaches without signing in: the script, and where it checks in and sends scans. */
@Controller('server-scan')
export class ServerScanReportsController {
  constructor(@Inject(ServerScansService) private readonly scans: ServerScansService) {}

  @Get('script')
  @Header('Content-Type', 'text/plain; charset=utf-8')
  script() {
    return SERVER_SCAN_SCRIPT;
  }

  /** The agent's check-in, once a minute, with the asset's token as a Bearer token. */
  @Post('check-in')
  @HttpCode(200)
  checkIn(@Headers('authorization') authorization: string | undefined, @Body() body: unknown) {
    return this.scans.checkIn(bearer(authorization), body);
  }

  /** A scan report, as text/plain, with the asset's token as a Bearer token. */
  @Post('reports')
  @HttpCode(200)
  @Header('Content-Type', 'text/plain; charset=utf-8')
  receive(@Headers('authorization') authorization: string | undefined, @Body() body: unknown) {
    if (typeof body !== 'string') {
      throw new BadRequestException('Send the report as text/plain, as the scan script does.');
    }
    return this.scans.receive(bearer(authorization), body);
  }
}

@Controller('assets/:id/scan')
@UseGuards(MemberGuard)
export class ServerScansController {
  constructor(@Inject(ServerScansService) private readonly scans: ServerScansService) {}

  @Get()
  get(@Member() member: CurrentMember, @Param('id', ParseUUIDPipe) id: string) {
    return this.scans.forAsset(member.organizationId, id);
  }

  /** A new token, shown once. It replaces the asset's old one. */
  @Post('token')
  setUp(@Member() member: CurrentMember, @Param('id', ParseUUIDPipe) id: string) {
    return this.scans.setUp(member, id);
  }

  /** Asks the agent for a scan at its next check-in. */
  @Post('request')
  @HttpCode(200)
  request(@Member() member: CurrentMember, @Param('id', ParseUUIDPipe) id: string) {
    return this.scans.requestScan(member, id);
  }

  @Delete('token')
  @HttpCode(204)
  async stop(@Member() member: CurrentMember, @Param('id', ParseUUIDPipe) id: string) {
    await this.scans.stop(member, id);
  }
}
