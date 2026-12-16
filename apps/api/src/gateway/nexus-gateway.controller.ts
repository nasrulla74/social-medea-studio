import { Body, Controller, Get, Header, HttpCode, Post, UseGuards, UseInterceptors } from '@nestjs/common'
import type { GatewaySpecialistId } from '@social-medea/shared-types'
import { SyntheticPreviewEnabledGuard } from './synthetic-preview-http'
import { WorkspaceGuard } from '../common/context/workspace.guard'
import { WorkspaceInterceptor } from '../common/context/workspace.interceptor'
import { syntheticPreview } from './synthetic-preview'
import { success } from '../common/api-response'
import { WorkspaceAccess } from '../common/context/workspace-access.decorator'
import { getWorkspaceContext } from '../common/context/workspace-context'
import { WorkspacePermission } from '../common/context/workspace-permissions'

const specialistCatalog = [
  { id: 'tax-specialist', name: 'Tax Specialist', focus: 'Tax research and compliance preparation' },
  { id: 'accountant', name: 'Accountant', focus: 'Accounting review and reconciliation preparation' },
  { id: 'developer', name: 'Developer', focus: 'Application and API development' },
  { id: 'hr-officer', name: 'HR Officer', focus: 'Employment, payroll and pension preparation' },
  { id: 'xpat-administrator', name: 'Xpat Administrator', focus: 'Foreign labour and permit preparation' },
  { id: 'it-administrator', name: 'IT Administrator', focus: 'Infrastructure and operations planning' },
  { id: 'researcher', name: 'Researcher', focus: 'Technology, business and regulatory research' },
  { id: 'social-media-manager', name: 'Social Media Manager', focus: 'Digital marketing and content planning' },
] as const satisfies readonly { id: GatewaySpecialistId; name: string; focus: string }[]

@Controller('gateway')
export class NexusGatewayController {
  @Post('preview')
  @UseGuards(SyntheticPreviewEnabledGuard, WorkspaceGuard)
  @UseInterceptors(WorkspaceInterceptor)
  @WorkspacePermission('read')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  preview(@Body() raw: unknown) {
    return syntheticPreview(getWorkspaceContext(), raw)
  }

  @Get('specialists')
  @WorkspaceAccess()
  @WorkspacePermission('read')
  @Header('Cache-Control', 'no-store')
  listSpecialists() {
    getWorkspaceContext()
    return success({
      catalogVersion: 1,
      specialists: specialistCatalog.map(specialist => ({
        ...specialist,
        availability: 'catalog-only' as const,
      })),
    })
  }
}
