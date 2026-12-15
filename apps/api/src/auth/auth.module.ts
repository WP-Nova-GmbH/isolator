import { isClerkAPIResponseError } from '@clerk/backend/errors';
import { Global, Inject, Logger, Module, type OnApplicationBootstrap } from '@nestjs/common';
import { DB, type Database } from '../db/db.module';
import { createAuth, openClerkAccounts, type Auth } from './auth';

export const AUTH = Symbol('AUTH');

@Global()
@Module({
  providers: [{ provide: AUTH, useFactory: () => createAuth() }],
  exports: [AUTH],
})
export class AuthModule implements OnApplicationBootstrap {
  private readonly logger = new Logger('Clerk');

  constructor(
    @Inject(AUTH) private readonly auth: Auth,
    @Inject(DB) private readonly db: Database,
  ) {}

  /** In the background, so a slow Clerk doesn't hold up the start. The next start tries again. */
  onApplicationBootstrap() {
    openClerkAccounts(this.auth, this.db).then(
      ({ opened, failed }) => {
        if (opened) this.logger.log(`Opened Clerk accounts for people from before: ${opened}.`);
        for (const { userId, error } of failed) {
          this.logger.warn(`Couldn't open a Clerk account for user ${userId}: ${describe(error)}`);
        }
      },
      (error) => this.logger.warn(`Couldn't open Clerk accounts: ${describe(error)}`),
    );
  }
}

/** Clerk says what it refused in its errors, such as a sign-in method the instance lacks. */
function describe(error: unknown) {
  if (isClerkAPIResponseError(error)) {
    return error.errors.map((e) => e.longMessage ?? e.message).join(' ');
  }
  return error instanceof Error ? error.message : String(error);
}
