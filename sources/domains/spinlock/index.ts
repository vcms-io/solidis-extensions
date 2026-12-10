import { randomUUID } from 'node:crypto';

import { SolidisCommandError } from '@vcms-io/solidis';

import { RELEASE_SCRIPT } from '../../common/scripts.ts';
import { timeout } from '../../common/utils.ts';

import type { SolidisClientExtensions } from '@vcms-io/solidis';
import type { evaluate } from '@vcms-io/solidis/command/eval';
import type { set } from '@vcms-io/solidis/command/set';

export async function spinLock(
  this: SolidisClientExtensions<{ set: typeof set; eval: typeof evaluate }>,
  key: string,
  options?: {
    logger?: { debug: (...parameters: unknown[]) => unknown };
    maxAttempts?: number;
    retryInterval?: number;
    expireInMilliseconds?: number;
    prefix?: string;
  },
) {
  if (
    !this.set ||
    !this.eval ||
    typeof this.set !== 'function' ||
    typeof this.eval !== 'function'
  ) {
    throw new SolidisCommandError(
      'You should extend client with set and eval commands',
    );
  }

  const {
    logger,
    maxAttempts = 100,
    retryInterval = 50,
    expireInMilliseconds = maxAttempts * retryInterval * 2,
    prefix = 'lock',
  } = options ?? {};

  const lockKey = `${prefix ? `${prefix}:` : ''}${key}`;
  const lockValue = randomUUID();

  let attempts = 0;

  while (attempts < maxAttempts) {
    const acquired = await this.set(lockKey, lockValue, {
      expireInMilliseconds,
      setIfKeyNotExists: true,
    });

    if (acquired) {
      logger?.debug(`Acquired lock for key '${lockKey}'`);

      return {
        unlock: async () => {
          try {
            const releasedCount = await this.eval(
              RELEASE_SCRIPT,
              [lockKey],
              [lockValue],
            );

            logger?.debug(
              releasedCount === 1
                ? `Unlocked key '${lockKey}'`
                : `Lock for key '${lockKey}' expired before unlock`,
            );
          } catch (error) {
            logger?.debug(`Failed to unlock for key '${lockKey}'`, error);
          }
        },
      };
    }

    await timeout(retryInterval);

    attempts += 1;
  }

  throw new Error(`Failed to acquire lock for key '${lockKey}'`);
}
