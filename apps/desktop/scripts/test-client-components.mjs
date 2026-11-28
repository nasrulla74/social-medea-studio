import assert from 'node:assert/strict'
import { resolve } from 'node:path'

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

const server = await createServer({
  configFile: false,

  resolve: {
    alias: {
      '@': resolve(process.cwd(), 'src'),
    },
  },

  server: {
    middlewareMode: true,
    watch: null,
  },

  appType: 'custom',
})

let passed = 0

function test(name, callback) {
  callback()
  passed++
  console.log(`PASS: ${name}`)
}

try {
  const {
    ClientAvatar,
    ClientStatusBadge,
    ClientIndustryLabel,
    ClientTypeLabel,
    ClientIdentity,
    ClientStatCard,
    ClientStatistics,
    ClientRowActions,
  } = await server.ssrLoadModule(
    '/src/features/clients/components/index.ts'
  )

  const {
    MOCK_CLIENT_DIRECTORY,
    MOCK_CLIENT_STATISTICS,
  } = await server.ssrLoadModule(
    '/src/features/clients/mocks/index.ts'
  )

  const {
    TooltipProvider,
  } = await server.ssrLoadModule(
    '/src/components/ui/tooltip.tsx'
  )

  const { Users } = await import('lucide-react')

  const activeClient = MOCK_CLIENT_DIRECTORY.find(
    (client) => client.status === 'active'
  )

  const archivedClient = MOCK_CLIENT_DIRECTORY.find(
    (client) => client.status === 'archived'
  )

  function render(Component, props) {
    return renderToStaticMarkup(
      createElement(Component, props)
    )
  }

  function renderWithTooltip(Component, props) {
    return renderToStaticMarkup(
      createElement(
        TooltipProvider,
        { delay: 400 },
        createElement(Component, props)
      )
    )
  }

  test('Client avatar initials', () => {
    const html = render(ClientAvatar, {
      name: 'Ocean Pearl Resort',
    })

    assert.match(html, />OP</)
  })

  test('Empty avatar name fallback', () => {
    const html = render(ClientAvatar, {
      name: '   ',
    })

    assert.match(html, />\?</)
  })

  test('Client avatar logo', () => {
    const html = render(ClientAvatar, {
      name: 'Demo Client',
      logoUrl: '/demo-logo.png',
    })

    assert.match(html, /demo-logo\.png/)
    assert.match(html, /<img/)
  })

  test('Active status label', () => {
    const html = render(ClientStatusBadge, {
      status: 'active',
    })

    assert.match(html, />Active</)
    assert.match(html, /bg-emerald-500/)
  })

  test('Archived status label', () => {
    const html = render(ClientStatusBadge, {
      status: 'archived',
    })

    assert.match(html, />Archived</)
  })

  test('Industry label', () => {
    const html = render(ClientIndustryLabel, {
      industry: 'hospitality',
    })

    assert.match(html, /Hospitality/)
  })

  test('Unclassified industry fallback', () => {
    const html = render(ClientIndustryLabel, {
      industry: null,
    })

    assert.match(html, /Unclassified/)
  })

  test('Client type label', () => {
    const html = render(ClientTypeLabel, {
      type: 'business',
    })

    assert.match(html, /Business/)
  })

  test('Client identity', () => {
    const html = render(ClientIdentity, {
      client: activeClient,
    })

    assert.ok(html.includes(activeClient.name))
    assert.ok(html.includes(activeClient.code))
  })

  test('Clickable client identity', () => {
    const html = render(ClientIdentity, {
      client: activeClient,
      onClick: () => {},
    })

    assert.match(html, /<button/)
  })

  test('Statistics card', () => {
    const html = render(ClientStatCard, {
      label: 'Total Clients',
      value: 30,
      icon: Users,
    })

    assert.match(html, /Total Clients/)
    assert.match(html, />30</)
  })

  test('Selected statistics card', () => {
    const html = render(ClientStatCard, {
      label: 'Active Clients',
      value: 18,
      icon: Users,
      selected: true,
      onClick: () => {},
    })

    assert.match(html, /aria-pressed="true"/)
  })

  test('Statistics collection', () => {
    const html = render(ClientStatistics, {
      statistics: MOCK_CLIENT_STATISTICS,
    })

    for (const label of [
      'Total Clients',
      'Active Clients',
      'Onboarding',
      'On Hold',
    ]) {
      assert.ok(html.includes(label))
    }
  })

  test('Active client actions', () => {
    const html = renderWithTooltip(
      ClientRowActions,
      {
        client: activeClient,
        onView: () => {},
        onEdit: () => {},
        onArchive: () => {},
        onRestore: () => {},
      }
    )

    assert.match(html, /aria-label="View client"/)
    assert.match(html, /aria-label="Edit client"/)
    assert.match(html, /aria-label="Archive client"/)

    assert.doesNotMatch(
      html,
      /aria-label="Restore client"/
    )
  })

  test('Archived client actions', () => {
    const html = renderWithTooltip(
      ClientRowActions,
      {
        client: archivedClient,
        onView: () => {},
        onEdit: () => {},
        onArchive: () => {},
        onRestore: () => {},
      }
    )

    assert.match(html, /aria-label="View client"/)
    assert.match(html, /aria-label="Restore client"/)

    assert.doesNotMatch(
      html,
      /aria-label="Edit client"/
    )

    assert.doesNotMatch(
      html,
      /aria-label="Archive client"/
    )
  })

  test('Omit unavailable actions', () => {
    const html = renderWithTooltip(
      ClientRowActions,
      {
        client: activeClient,
        onView: () => {},
      }
    )

    assert.match(html, /aria-label="View client"/)

    assert.doesNotMatch(
      html,
      /aria-label="Edit client"/
    )

    assert.doesNotMatch(
      html,
      /aria-label="Archive client"/
    )
  })

  console.log(
    `\nAll ${passed} client component checks passed.`
  )
} finally {
  await server.close()
}
