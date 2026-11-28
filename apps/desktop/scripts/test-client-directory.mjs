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

function check(name, callback) {
  callback()
  passed += 1
  console.log(`PASS: ${name}`)
}

try {
  const {
    ClientDirectoryTable,
    ClientDirectoryPagination,
    ClientDirectoryPanel,
  } = await server.ssrLoadModule(
    '/src/features/clients/components/directory/index.ts'
  )

  const { MockClientService } =
    await server.ssrLoadModule(
      '/src/features/clients/services/mock-client.service.ts'
    )

  const { TooltipProvider } =
    await server.ssrLoadModule(
      '/src/components/ui/tooltip.tsx'
    )

  const service = new MockClientService()
  const data = await service.list()

  const noop = () => {}

  function render(Component, props) {
    return renderToStaticMarkup(
      createElement(
        TooltipProvider,
        null,
        createElement(Component, props)
      )
    )
  }

  const panelProps = {
    data,
    isPending: false,
    isFetching: false,
    isPlaceholderData: false,
    isError: false,
    error: null,
    onRetry: noop,
    onResetFilters: noop,
    onPageChange: noop,
    onPageSizeChange: noop,
  }

  const tableHtml = render(ClientDirectoryTable, {
    clients: data.items,
  })

  check('Directory table accessibility label', () => {
    assert.ok(
      tableHtml.includes('aria-label="Client directory"')
    )
  })

  check('All eight directory columns render', () => {
    const headings = [
      'Client',
      'Type',
      'Industry',
      'Status',
      'Brands',
      'Contacts',
      'Social',
      'Services',
    ]

    for (const heading of headings) {
      assert.ok(
        tableHtml.includes(`>${heading}<`),
        `Missing column: ${heading}`
      )
    }
  })

  check('All current-page client records render', () => {
    for (const client of data.items) {
      assert.ok(
        tableHtml.includes(client.code),
        `Missing client: ${client.code}`
      )
    }
  })

  check('Table refresh accessibility state', () => {
    const html = render(ClientDirectoryTable, {
      clients: data.items,
      isRefreshing: true,
    })

    assert.ok(html.includes('aria-busy="true"'))
  })

  const paginationHtml = render(
    ClientDirectoryPagination,
    {
      meta: data.meta,
      onPageChange: noop,
      onPageSizeChange: noop,
    }
  )

  check('Pagination displays correct record range', () => {
    assert.equal(data.meta.totalItems, 27)
    assert.equal(data.items.length, 25)
    assert.ok(paginationHtml.includes('27'))
    assert.ok(paginationHtml.includes('25'))
    assert.ok(paginationHtml.includes('Showing'))
  })

  check('Pagination navigation controls render', () => {
    for (const label of [
      'First page',
      'Previous page',
      'Next page',
      'Last page',
    ]) {
      assert.ok(
        paginationHtml.includes(label),
        `Missing pagination control: ${label}`
      )
    }
  })

  check('Page size options render', () => {
    for (const size of [10, 25, 50, 100]) {
      assert.ok(
        paginationHtml.includes(`value="${size}"`),
        `Missing page size: ${size}`
      )
    }
  })

  check('Loaded directory panel renders records', () => {
    const html = render(
      ClientDirectoryPanel,
      panelProps
    )

    assert.ok(html.includes('Client Directory'))
    assert.ok(html.includes('27 matching'))
    assert.ok(html.includes('aria-label="Client directory"'))
  })

  check('Directory loading state renders', () => {
    const html = render(ClientDirectoryPanel, {
      ...panelProps,
      data: undefined,
      isPending: true,
    })

    assert.ok(html.includes('Loading clients'))
    assert.ok(!html.includes('<table'))
  })

  check('Directory error state renders', () => {
    const html = render(ClientDirectoryPanel, {
      ...panelProps,
      data: undefined,
      isError: true,
      error: new Error('Connection failed'),
    })

    assert.ok(html.includes('Unable to load clients'))
    assert.ok(html.includes('Connection failed'))
    assert.ok(!html.includes('<table'))
  })

  check('Directory empty state renders', () => {
    const html = render(ClientDirectoryPanel, {
      ...panelProps,
      data: {
        items: [],
        meta: {
          ...data.meta,
          totalItems: 0,
          totalPages: 0,
          hasNextPage: false,
          hasPreviousPage: false,
        },
      },
    })

    assert.ok(html.includes('No clients found'))
    assert.ok(html.includes('Reset filters'))
    assert.ok(!html.includes('<table'))
  })

  check('Background refresh preserves client records', () => {
    const html = render(ClientDirectoryPanel, {
      ...panelProps,
      isFetching: true,
      isPlaceholderData: true,
    })

    assert.ok(html.includes('Refreshing'))
    assert.ok(html.includes('<table'))
    assert.ok(html.includes('aria-busy="true"'))
  })

  console.log(
    `\nAll ${passed} client directory checks passed.`
  )
} finally {
  await server.close()
}
