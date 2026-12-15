import { Logger } from '@nestjs/common'
import type { DatabaseService } from '../database/database.service'
import { getWorkspaceId } from '../common/context/workspace-context'

// A metering outage must not discard a successful paid generation and trigger another request.
export async function recordGeneration(
  db: DatabaseService,
  ai: { provider: string; model: string },
  task: string,
) {
  try {
    await db.aiGeneration.create({
      data: { workspaceId: getWorkspaceId(), provider: ai.provider, model: ai.model, task },
    })
  } catch {
    Logger.warn('Could not record AI usage.', 'Dashboard')
  }
}
