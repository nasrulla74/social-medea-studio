import {
  Injectable,
  Inject,
} from '@nestjs/common'

import type { Prisma } from '@social-medea/database'

import { DatabaseService } from './database.service'

const prefixes = {
  client: 'CL',
  brand: 'BR',
  service: 'SV',
  package: 'PK',
} as const

export type WorkspaceCounterKey = keyof typeof prefixes

@Injectable()
export class WorkspaceCounterService {
  constructor(
    @Inject(DatabaseService)
    private readonly database: DatabaseService
  ) {}

  async next(
    workspaceId: string,
    key: WorkspaceCounterKey,
    transaction?: Prisma.TransactionClient
  ): Promise<string> {
    const database = transaction ?? this.database

    const counter = await database.workspaceCounter.upsert({
      where: {
        workspaceId_key: {
          workspaceId,
          key,
        },
      },
      update: {
        value: {
          increment: 1,
        },
      },
      create: {
        workspaceId,
        key,
        value: 1,
      },
    })

    return (
      prefixes[key] +
      '-' +
      String(counter.value).padStart(5, '0')
    )
  }
}
