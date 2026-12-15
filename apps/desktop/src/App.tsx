import { TeamPage } from '@/pages/TeamPage'
import { Billing } from '@/features/billing/Billing'
import { Analytics } from '@/features/analytics/Analytics'
import { Campaigns } from '@/features/campaigns/Campaigns'
import { SocialConnections } from '@/features/content/SocialConnections'
import { ContentStudio } from '@/features/content/ContentStudio'
import {MediaLibrary} from '@/features/media/MediaLibrary'
import { WorkflowsPage } from '@/features/workflows/WorkflowsPage'
import { ClientsPage } from '@/features/clients'
import { ServersPage } from '@/features/servers/ServersPage'
import { AppSidebar } from '@/components/layout/AppSidebar'
import { AppHeader } from '@/components/layout/AppHeader'
import { ModulePlaceholder } from '@/components/common/ModulePlaceholder'

import { DashboardPage } from '@/pages/DashboardPage'
import { SettingsPage } from '@/pages/SettingsPage'

import { useTheme } from '@/hooks/useTheme'
import { useNavigation } from '@/hooks/useNavigation'

import './App.css'

import { BrandStudio } from '@/features/clients/pages/BrandStudio'
import { AiPage } from '@/features/ai/AiPage'

function App() {
  const {
    activePage,
    activeItem,
    navigate,
  } = useNavigation()

  const {
    theme,
    resolvedTheme,
    setTheme,
    toggleTheme,
  } = useTheme()

  function renderPage() {
    switch (activePage) {
      case 'brand-studio':
        return <BrandStudio />

      case 'content-studio':
        return <ContentStudio />
      case 'social-connections':
        return <SocialConnections />
      case 'team':
        return <TeamPage navigate={navigate} />
      case 'billing':
        return <Billing />
      case 'analytics':
        return <Analytics />
      case 'campaigns':
        return <Campaigns />
      case 'content-calendar':
        return <ContentStudio agenda />

      case 'media-library':
        return <MediaLibrary />

      case 'ai-agents':
        return <AiPage />

      case 'workflows':
        return <WorkflowsPage />

      case 'servers':
        return <ServersPage />

      case 'clients':
        return <ClientsPage />

      case 'dashboard':
        return <DashboardPage navigate={navigate} />

      case 'settings':
        return (
          <SettingsPage
            theme={theme}
            onThemeChange={setTheme}
          />
        )

      default:
        return (
          <ModulePlaceholder
            title={activeItem.label}
            description={activeItem.description}
            icon={activeItem.icon}
          />
        )
    }
  }

  return (
    <div className="app-layout">
      <AppSidebar
        activePage={activePage}
        onNavigate={navigate}
      />

      <main
        className={
          activePage === 'clients'
            ? 'main-content main-content--workspace'
            : 'main-content'
        }
      >
        <AppHeader
          onTeam={() => navigate('team')}
          activePage={activeItem.label}
          resolvedTheme={resolvedTheme}
          onToggleTheme={toggleTheme}
        />

        <section className="page-content">
          {renderPage()}
        </section>
      </main>
    </div>
  )
}

export default App
