import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseIntPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  AdministratorsOnly,
  Member,
  MemberGuard,
  type CurrentMember,
} from '../members/current-member';
import { parseBody } from '../validation';
import { connectInput, GitHubService } from './github.service';

@Controller('github')
@UseGuards(MemberGuard)
export class GitHubController {
  constructor(@Inject(GitHubService) private readonly github: GitHubService) {}

  @Get()
  status(@Member() member: CurrentMember) {
    return this.github.status(member.organizationId);
  }

  /** Connecting a GitHub account is one of the Organization's settings. */
  @Post('installations')
  @AdministratorsOnly()
  connect(@Member() member: CurrentMember, @Body() body: unknown) {
    return this.github.connect(member, parseBody(connectInput, body));
  }

  @Delete('installations/:id')
  @AdministratorsOnly()
  @HttpCode(204)
  async disconnect(@Member() member: CurrentMember, @Param('id', ParseIntPipe) id: number) {
    await this.github.disconnect(member, id);
  }

  @Get('repositories')
  repositories(@Member() member: CurrentMember) {
    return this.github.repositories(member.organizationId);
  }
}
