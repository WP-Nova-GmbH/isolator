import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { Member, MemberGuard, type CurrentMember } from '../members/current-member';
import { parseBody } from '../validation';
import { RepositoryScanner } from './repository-scanner';
import { linkInput, RepositoryScansService } from './repository-scans.service';

@Controller('assets/:id/repository')
@UseGuards(MemberGuard)
export class RepositoryScansController {
  constructor(
    @Inject(RepositoryScansService)
    private readonly scans: RepositoryScansService,
    @Inject(RepositoryScanner) private readonly scanner: RepositoryScanner,
  ) {}

  @Get()
  get(@Member() member: CurrentMember, @Param('id', ParseUUIDPipe) id: string) {
    const scanning = this.scanner.isScanning(member.organizationId, id);
    return this.scans.forAsset(member.organizationId, id, scanning);
  }

  /** Links the repository, and scans it straight away. */
  @Put()
  async link(
    @Member() member: CurrentMember,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: unknown,
  ) {
    const linked = await this.scans.link(member, id, parseBody(linkInput, body));
    this.scanner.wake();
    return linked;
  }

  @Delete()
  @HttpCode(204)
  async unlink(@Member() member: CurrentMember, @Param('id', ParseUUIDPipe) id: string) {
    await this.scans.unlink(member, id);
  }

  @Post('scan')
  @HttpCode(200)
  async scan(@Member() member: CurrentMember, @Param('id', ParseUUIDPipe) id: string) {
    const requested = await this.scans.requestScan(member, id);
    this.scanner.wake();
    return requested;
  }
}
