import { useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { RefreshCw, Plus } from 'lucide-react'
import { shiftDay } from '@social-medea/shared-types'
import { useAuth } from '@/features/auth/context/auth-context'
import { request } from '@/features/ai/request'
import { money, cents } from '@/features/campaigns/money'
import { useDirectory, request as workflow, field, stack, failure } from '@/features/workflows/api'
import { Button } from '@/components/ui/button'
import { PageContainer } from '@/components/layout/PageContainer'
import { PageHeader } from '@/components/layout/PageHeader'
import { status, summary, type Ledger } from './model'
const table =
  'w-full text-left text-xs [&_th]:bg-muted [&_th]:font-medium [&_td]:border-t [&_td]:p-2 [&_th]:p-2'
export function Billing() {
  const a = useAuth()
  return a && ['owner', 'admin'].includes(a.workspace.role) ? (
    <Desk key={a.workspace.id} workspace={a.workspace.id} />
  ) : (
    <p>Billing requires administrator or owner access.</p>
  )
}
function Desk({ workspace }: { workspace: string }) {
  const list = useQuery({
    queryKey: ['billing', workspace],
    queryFn: () => request<Ledger>(workspace, 'POST', '/billing', { op: 'list' }),
    retry: false,
    gcTime: 0,
  })
  const directory = useDirectory(workspace)
  const [tab, view] = useState('Invoices'),
    [search, find] = useState(''),
    [state, filter] = useState('All'),
    [selected, select] = useState(''),
    [busy, lock] = useState(false),
    [notice, say] = useState(''),
    [error, warn] = useState(''),
    [client, setClient] = useState(''),
    [flow, choose] = useState('')
  const d = list.data
  if (!d)
    return (
      <p>
        {list.error?.message ?? 'Loading billing…'}{' '}
        {list.error && <Button onClick={() => void list.refetch()}>Retry</Button>}
      </p>
    )
  const { today, invoices, clients, subscriptions, runs } = d
  const i = invoices.find((v) => v.id === selected)
  const run = runs.find((r) => r.reference === i?.reference)
  const flows =
    directory.data?.workflows.filter((w) => !w.archived && w.config.kind === 'out_invoice') ?? []
  const w = flows.find((v) => v.id === flow)
  const profile = directory.data?.profiles.find((p) => p.id === w?.config.connectionId)
  const active = clients.find((c) => c.id === client)
  const overdue = invoices.filter((v) => status(v, today) === 'Overdue').length
  const visible = invoices.filter(
    (v) =>
      (state === 'All' || status(v, today) === state) &&
      [v.reference, v.customer, v.label].join(' ').toLowerCase().includes(search.toLowerCase()),
  )
  function open(id: string) {
    select(id)
    choose('')
    warn('')
    say('')
    setClient('')
  }
  async function save(fn: () => Promise<string>, close = false) {
    if (busy) return
    lock(true)
    say('')
    warn('')
    try {
      const result = await fn()
      if (close) {
        open('')
        view('Invoices')
        filter('All')
        find('')
      }
      say(result)
    } catch (e) {
      warn(failure(e))
    } finally {
      await list.refetch()
      lock(false)
    }
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const get = (k: string) => String(form.get(k) ?? '').trim()
    void save(async () => {
      const amount = cents(get('amount'))
      if (amount <= 0) throw Error('Enter an amount above zero.')
      await request(
        workspace,
        'POST',
        '/billing',
        i
          ? { op: 'pay', id: i.id, amount, previous: i.paid, day: get('day'), receipt: get('receipt') }
          : {
              op: 'charge',
              amount,
              reference: get('reference').toUpperCase(),
              clientId: client,
              label: get('label'),
              currency: get('currency').toUpperCase(),
              issued: get('issued'),
              due: get('due'),
            },
      )
      return i ? 'Payment recorded.' : 'Invoice created.'
    }, !i)
  }
  function post() {
    if (
      !i ||
      !w ||
      !profile ||
      run ||
      !window.confirm(
        'Post ' +
          i.reference +
          ' for ' +
          i.customer +
          ' · ' +
          money(i.amount, i.currency) +
          ' to ' +
          w.companyName +
          '? A missing customer will be created.',
      )
    )
      return
    void save(async () => {
      const result = await workflow<{ moveId: number }>(workspace, {
        op: 'post',
        id: w.id,
        revision: w.revision,
        connectionRevision: profile.revision,
        billingId: i.id,
        partner: i.customer,
        reference: i.reference,
        date: i.issued,
        due: i.due,
        total: i.amount / 100,
        currency: i.currency,
        description: i.label,
        lines: [
          {
            product: '',
            description: i.label,
            quantity: 1,
            unitPrice: i.amount / 100,
            account: '',
            journal: '',
            taxes: 'None',
          },
        ],
        payment: null,
        files: [],
        note: '',
      })
      return 'Posted Odoo document #' + result.moveId
    })
  }
  return (
    <PageContainer>
      <PageHeader
        title="Billing"
        description="Client invoices, subscriptions and collections"
        actions={
          <>
            <Button
              variant="outline"
              disabled={busy}
              title="Refresh billing"
              onClick={() => void list.refetch()}
            >
              <RefreshCw />
            </Button>
            <Button
              disabled={busy}
              onClick={() => {
                view('Invoices')
                open('new')
              }}
            >
              <Plus />
              New invoice
            </Button>
          </>
        }
      />
      <fieldset disabled={busy} data-post-busy={busy} className={stack}>
        <div className="flex flex-wrap gap-2">
          {['Invoices', 'Subscriptions', 'Profitability'].map((t) => (
            <Button
              key={t}
              variant={tab === t ? 'default' : 'outline'}
              onClick={() => {
                view(t)
                open('')
              }}
            >
              {t}
            </Button>
          ))}
          {overdue > 0 && (
            <Button
              className="ml-auto text-destructive"
              variant="outline"
              onClick={() => {
                view('Invoices')
                filter('Overdue')
                find('')
                open('')
              }}
            >
              {overdue} overdue · Review
            </Button>
          )}
        </div>
        {(error || list.error) && (
          <p role="alert" className="text-destructive">
            {error || list.error?.message}
          </p>
        )}
        {(notice || busy) && <p role="status">{busy ? 'Processing…' : notice}</p>}
        <div className="flex flex-wrap items-start gap-3">
          <section className="min-w-0 flex-[2_1_480px] overflow-auto rounded-md border">
            {tab === 'Invoices' ? (
              <>
                <div className="flex gap-2 p-2">
                  <input
                    className={field}
                    placeholder="Search client, reference or service"
                    value={search}
                    onChange={(e) => find(e.target.value)}
                  />
                  <select
                    aria-label="Invoice status"
                    className={field + ' max-w-36'}
                    value={state}
                    onChange={(e) => filter(e.target.value)}
                  >
                    {['All', 'Open', 'Partial', 'Overdue', 'Paid'].map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <table className={table}>
                  <thead>
                    <tr>
                      <th>Invoice</th>
                      <th>Client</th>
                      <th>Due</th>
                      <th>Total</th>
                      <th>Balance</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((v) => (
                      <tr
                        key={v.id}
                        className={selected === v.id ? 'bg-muted' : 'hover:bg-muted/50'}
                        onClick={() => open(v.id)}
                      >
                        <td>
                          <button className="font-medium underline">{v.reference}</button>
                          <div>{v.issued}</div>
                        </td>
                        <td>
                          {v.customer}
                          <div className="text-muted-foreground">{v.label}</div>
                        </td>
                        <td>{v.due}</td>
                        <td>{money(v.amount, v.currency)}</td>
                        <td>{money(v.amount - v.paid, v.currency)}</td>
                        <td className={status(v, today) === 'Overdue' ? 'text-destructive' : ''}>
                          {status(v, today)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!visible.length && <p className="p-4">No matching invoices.</p>}
              </>
            ) : tab === 'Subscriptions' ? (
              <>
                <p className="p-3">
                  Manage packages, pricing and schedules in Clients → Services. Generate one due period
                  at a time with 14-day terms.
                </p>
                <table className={table}>
                  <thead>
                    <tr>
                      <th>Client / Package</th>
                      <th>Cycle</th>
                      <th>Price</th>
                      <th>Next issue</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {subscriptions.map((s) => {
                      const issued = (
                        s.nextBillingDate ?? (s.currentPeriodStart ? null : s.startDate)
                      )?.slice(0, 10)
                      const name = clients.find((c) => c.id === s.clientId)?.name
                      return (
                        <tr key={s.id}>
                          <td>
                            {name}
                            <div>{s.name}</div>
                          </td>
                          <td>
                            {s.billingCycle}
                            {!s.autoRenew && ' · final'}
                          </td>
                          <td>
                            {s.currencyCode} {s.price}
                          </td>
                          <td>{issued ?? (s.currentPeriodStart ? 'No next date' : 'Set date')}</td>
                          <td>
                            <Button
                              variant="outline"
                              disabled={
                                !issued ||
                                issued > today ||
                                !!(s.endDate && issued > s.endDate.slice(0, 10))
                              }
                              onClick={() => {
                                if (
                                  window.confirm(
                                    'Invoice ' +
                                      name +
                                      ' for ' +
                                      s.currencyCode +
                                      ' ' +
                                      s.price +
                                      ' on ' +
                                      issued +
                                      ' and advance the subscription?',
                                  )
                                )
                                  void save(async () => {
                                    await request(workspace, 'POST', '/billing', {
                                      op: 'renew',
                                      id: s.id,
                                      revision: s.updatedAt,
                                      issued,
                                    })
                                    return 'Subscription invoiced.'
                                  })
                              }}
                            >
                              Generate
                            </Button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
                {!subscriptions.length && <p className="p-4">No active subscriptions.</p>}
              </>
            ) : (
              <>
                <p className="p-3">
                  Lifetime contribution equals invoiced revenue minus recorded campaign expenses.
                  Excludes other operating costs.
                </p>
                <table className={table}>
                  <thead>
                    <tr>
                      <th>Client</th>
                      <th>Invoiced</th>
                      <th>Collected</th>
                      <th>Outstanding</th>
                      <th>Campaign costs</th>
                      <th>Contribution</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary(d).map((r, n) => (
                      <tr key={n}>
                        <td>{r.name}</td>
                        {[r.amount, r.paid, r.amount - r.paid, r.cost, r.amount - r.cost].map((v, k) => (
                          <td key={k}>{money(v, r.currency)}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}
          </section>
          {selected && (
            <aside className={stack + ' flex-[1_1_290px] rounded-md border p-3'}>
              <div className="flex items-center justify-between">
                <strong>{i?.reference ?? 'One-time charge'}</strong>
                <Button variant="ghost" onClick={() => open('')}>
                  Close
                </Button>
              </div>
              {selected === 'new' ? (
                <form className={stack} onSubmit={submit}>
                  <label>
                    Client
                    <select
                      className={field}
                      required
                      value={client}
                      onChange={(e) => setClient(e.target.value)}
                    >
                      <option value="">Select client</option>
                      {clients.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Reference after INV-
                    <input
                      required
                      name="reference"
                      className={field}
                      maxLength={48}
                      pattern="[A-Za-z0-9][A-Za-z0-9._\-]*"
                    />
                  </label>
                  <label>
                    Service or extra charge
                    <input className={field} required name="label" maxLength={160} />
                  </label>
                  <label>
                    Amount
                    <input className={field} required name="amount" inputMode="decimal" />
                  </label>
                  <label>
                    Currency
                    <input
                      key={client}
                      required
                      className={field}
                      name="currency"
                      defaultValue={active?.currencyCode ?? 'MVR'}
                      pattern="[A-Za-z]{3}"
                    />
                  </label>
                  <label>
                    Issue date
                    <input
                      className={field}
                      required
                      name="issued"
                      type="date"
                      max={today}
                      defaultValue={today}
                    />
                  </label>
                  <label>
                    Due date
                    <input
                      className={field}
                      required
                      type="date"
                      name="due"
                      defaultValue={shiftDay(today, 14)}
                    />
                  </label>
                  <Button type="submit">Issue invoice</Button>
                </form>
              ) : (
                i && (
                  <>
                    <strong>
                      {i.customer} · {money(i.amount, i.currency)}
                    </strong>
                    <p>
                      {i.label} · Due {i.due}
                    </p>
                    <h3 className="border-t pt-3 font-semibold">
                      Payments · {money(i.amount - i.paid, i.currency)} outstanding
                    </h3>
                    {i.payments.map((p) => (
                      <p key={p.id}>
                        {p.day} · {p.receipt} · {money(p.amount, i.currency)}
                      </p>
                    ))}
                    {i.amount > i.paid && (
                      <form key={i.id + i.paid} onSubmit={submit} className={stack}>
                        <label>
                          Payment date
                          <input
                            name="day"
                            className={field}
                            required
                            type="date"
                            min={i.issued}
                            max={today}
                            defaultValue={today}
                          />
                        </label>
                        <label>
                          Receipt reference
                          <input className={field} name="receipt" required maxLength={160} />
                        </label>
                        <label>
                          Amount
                          <input
                            name="amount"
                            className={field}
                            required
                            defaultValue={((i.amount - i.paid) / 100).toFixed(2)}
                          />
                        </label>
                        <Button type="submit" variant="outline">
                          Record payment in Studio
                        </Button>
                        {today > i.due && (
                          <textarea
                            readOnly
                            aria-label="Overdue reminder"
                            className="rounded-md border p-2"
                            rows={4}
                            value={
                              'Dear ' +
                              i.customer +
                              ', invoice ' +
                              i.reference +
                              ' was due on ' +
                              i.due +
                              '. Please arrange payment of ' +
                              money(i.amount - i.paid, i.currency) +
                              '. Thank you.'
                            }
                          />
                        )}
                      </form>
                    )}
                    <h3 className="border-t pt-3 font-semibold">Odoo invoice</h3>
                    {run ? (
                      <p>
                        {run.stage} {run.moveId && '#' + run.moveId} · See Workflow history
                      </p>
                    ) : (
                      <>
                        <select
                          className={field}
                          aria-label="Invoice workflow"
                          value={flow}
                          onChange={(e) => choose(e.target.value)}
                        >
                          <option value="">Select customer invoice workflow</option>
                          {flows.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.config.name} · {f.companyName}
                            </option>
                          ))}
                        </select>
                        {directory.error?.message ||
                          (!flows.length && 'Create a customer invoice workflow first.')}
                        {w && (
                          <p>
                            {profile?.name} · {w.companyName} · {w.journalName} · {w.accountName}
                          </p>
                        )}
                        <p>
                          Tax-free invoice using the client name. Payments are tracked separately in
                          Studio. Check Workflow history after any interruption.
                        </p>
                        <Button disabled={!profile || !w} onClick={post}>
                          Post to Odoo
                        </Button>
                      </>
                    )}
                  </>
                )
              )}
            </aside>
          )}
        </div>
      </fieldset>
    </PageContainer>
  )
}
