import {
  Users,
  UserCheck,
  UserPlus,
  PauseCircle,
} from 'lucide-react'

import type {
  ClientStatus,
  ClientStatistics as ClientStatisticsData,
} from '@social-medea/shared-types'

import { ClientStatCard } from './ClientStatCard'

interface ClientStatisticsProps {
  statistics: ClientStatisticsData
  selectedStatus?: ClientStatus | null
  onStatusSelect?: (
    status: ClientStatus | null
  ) => void
}

export function ClientStatistics({
  statistics,
  selectedStatus = null,
  onStatusSelect,
}: ClientStatisticsProps) {
  return (
    <div className="@container shrink-0">
      <div className="grid grid-cols-2 gap-2 @min-[760px]:grid-cols-4">
      <ClientStatCard
        label="Total Clients"
        value={statistics.totalClients}
        icon={Users}
        description="Including archived"
        selected={selectedStatus === null}
        onClick={
          onStatusSelect
            ? () => onStatusSelect(null)
            : undefined
        }
      />

      <ClientStatCard
        label="Active Clients"
        value={statistics.byStatus.active}
        icon={UserCheck}
        description="Current client relationships"
        selected={selectedStatus === 'active'}
        onClick={
          onStatusSelect
            ? () => onStatusSelect('active')
            : undefined
        }
      />

      <ClientStatCard
        label="Onboarding"
        value={statistics.byStatus.onboarding}
        icon={UserPlus}
        description="Clients being onboarded"
        selected={selectedStatus === 'onboarding'}
        onClick={
          onStatusSelect
            ? () => onStatusSelect('onboarding')
            : undefined
        }
      />

      <ClientStatCard
        label="On Hold"
        value={statistics.byStatus.on_hold}
        icon={PauseCircle}
        description="Temporarily paused"
        selected={selectedStatus === 'on_hold'}
        onClick={
          onStatusSelect
            ? () => onStatusSelect('on_hold')
            : undefined
        }
      />
      </div>
    </div>
  )
}
