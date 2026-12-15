import { Module } from '@nestjs/common';
import { GitHubApp, gitHubAppConfig } from './github-app';
import { GitHubController } from './github.controller';
import { GITHUB, GitHubService } from './github.service';

@Module({
  controllers: [GitHubController],
  providers: [
    {
      provide: GITHUB,
      // Null while the install has no GitHub App: everything else works without it.
      useFactory: () => {
        const config = gitHubAppConfig(process.env);
        return config ? new GitHubApp(config) : null;
      },
    },
    GitHubService,
  ],
  exports: [GITHUB],
})
export class GitHubModule {}
