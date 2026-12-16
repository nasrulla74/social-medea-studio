import { Controller, Get, Header } from '@nestjs/common'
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
] as const

@Controller('gateway')
@WorkspaceAccess()
export class NexusGatewayController {
  @Get('specialists')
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
