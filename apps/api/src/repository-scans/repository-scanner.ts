import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import type { GitHub } from '../github/github-app';
import { GITHUB } from '../github/github.service';
import { RepositoryScansService, type LinkToScan } from './repository-scans.service';

/** How often the scanner looks for repositories that are due. */
const TICK_MS = 60 * 1000;
/** After a scan fails outright, its repository waits this long before the next try. */
const RETRY_AFTER_MS = 60 * 60 * 1000;

const keyOf = (link: Pick<LinkToScan, 'organizationId' | 'assetId'>) =>
  `${link.organizationId} ${link.assetId}`;

/**
 * Scans linked repositories in the background, one at a time: each once a day, right after it is
 * linked, and when a Member asks. It runs inside the API until Isolator has a job queue (see
 * docs/scans.md). A scan writes the same Findings when it runs twice, so two API containers each
 * running one only cost GitHub requests.
 */
@Injectable()
export class RepositoryScanner implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(RepositoryScanner.name);
  private timer: NodeJS.Timeout | null = null;
  private running: Promise<void> | null = null;
  private again = false;
  private readonly scanning = new Set<string>();
  private readonly retryAfter = new Map<string, number>();

  constructor(
    @Inject(RepositoryScansService)
    private readonly scans: RepositoryScansService,
    @Inject(GITHUB) private readonly github: GitHub | null,
  ) {}

  onApplicationBootstrap() {
    if (!this.github) return;
    this.timer = setInterval(() => this.wake(), TICK_MS);
    this.timer.unref();
    this.wake();
  }

  onApplicationShutdown() {
    if (this.timer) clearInterval(this.timer);
  }

  /** Whether the scanner is reading this asset's repository from GitHub right now. */
  isScanning(organizationId: string, assetId: string) {
    return this.scanning.has(keyOf({ organizationId, assetId }));
  }

  /** Scans whatever is due. While a round runs, it runs one more round when it ends. */
  wake() {
    if (!this.github) return;
    if (this.running) {
      this.again = true;
      return;
    }
    this.running = this.round()
      .catch((error: unknown) => this.logger.error('Couldn’t look for repositories to scan', error))
      .finally(() => {
        this.running = null;
        if (this.again) {
          this.again = false;
          this.wake();
        }
      });
  }

  private async round() {
    for (const link of await this.scans.due()) {
      const key = keyOf(link);
      if ((this.retryAfter.get(key) ?? 0) > Date.now()) continue;
      this.scanning.add(key);
      try {
        await this.scans.scan(link);
        this.retryAfter.delete(key);
      } catch (error) {
        this.logger.error(`Couldn’t scan ${link.fullName}`, error);
        this.retryAfter.set(key, Date.now() + RETRY_AFTER_MS);
      } finally {
        this.scanning.delete(key);
      }
    }
  }
}
