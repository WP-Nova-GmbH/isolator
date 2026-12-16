import { Module } from '@nestjs/common';
import { CLAUDE, claudeConfig, createClaude } from './claude';
import { DraftingController } from './drafting.controller';
import { DraftingService } from './drafting.service';

@Module({
  controllers: [DraftingController],
  providers: [
    {
      provide: CLAUDE,
      // Null while the install has no key: drafting from records works without it.
      useFactory: () => {
        const config = claudeConfig(process.env);
        return config ? createClaude(config) : null;
      },
    },
    DraftingService,
  ],
})
export class DraftingModule {}
