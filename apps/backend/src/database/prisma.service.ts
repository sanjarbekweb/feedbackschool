import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import { STAFF_ROLES } from '../auth/dto/role-login.dto';

const TRANSIENT_TX_CODES = new Set(['P2024', 'P2028', 'P2034']);

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  async onModuleInit() {
    for (let attempt = 1; ; attempt++) {
      try {
        await this.$connect();
        await this.syncStandardRoles();
        this.logger.log('Database connected.');
        return;
      } catch (err) {
        if (attempt >= 5) throw err;
        this.logger.warn(`Database connection failed (attempt ${attempt}/5): ${(err as Error).message}`);
        await new Promise((resolve) => setTimeout(resolve, 2000));
      }
    }
  }

  /** Makes sure the five built-in staff roles exist and are active (one round trip). */
  private async syncStandardRoles() {
    await this.$transaction(
      Object.entries(STAFF_ROLES).map(([id, name]) =>
        this.staffRole.upsert({ where: { id }, update: { name, isActive: true }, create: { id, name } }),
      ),
    );
  }

  /** Interactive transaction with one retry on transient pool / timeout errors. */
  async transact<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    for (let attempt = 1; ; attempt++) {
      try {
        return await this.$transaction(fn, { maxWait: 10_000, timeout: 30_000 });
      } catch (err) {
        const code = (err as { code?: string }).code;
        const transient = (code && TRANSIENT_TX_CODES.has(code)) || /Transaction not found|closed transaction/.test(String((err as Error).message));
        if (attempt >= 2 || !transient) throw err;
        this.logger.warn(`Transient transaction error (${code ?? 'unknown'}), retrying once.`);
        await new Promise((resolve) => setTimeout(resolve, 300));
      }
    }
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
