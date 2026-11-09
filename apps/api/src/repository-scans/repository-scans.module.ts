import { Module } from '@nestjs/common';
import { GitHubModule } from '../github/github.module';
import { RepositoryScanner } from './repository-scanner';
import { RepositoryScansController } from './repository-scans.controller';
import { RepositoryScansService } from './repository-scans.service';

@Module({
  imports: [GitHubModule],
  controllers: [RepositoryScansController],
  providers: [RepositoryScansService, RepositoryScanner],
})
export class RepositoryScansModule {}
