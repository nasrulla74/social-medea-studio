import { lookup } from 'node:dns/promises'
import { request } from 'node:https'
import { BlockList } from 'node:net'
import { z } from 'zod'
import type { Catalogue, Choice, WorkflowConfig } from '@social-medea/shared-types'

export class WorkflowError extends Error {}
export class OdooRejection extends WorkflowError {}
export function ensure(ok: unknown, message: string): asserts ok {
  if (!ok) throw new WorkflowError(message)
}
const blocked = new BlockList()
for (const range of [
  '0.0.0.0/8',
  '10.0.0.0/8',
  '100.64.0.0/10',
  '127.0.0.0/8',
  '169.254.0.0/16',
  '172.16.0.0/12',
  '192.0.0.0/24',
  '192.0.2.0/24',
  '192.168.0.0/16',
  '192.88.99.0/24',
  '198.18.0.0/15',
  '198.51.100.0/24',
  '203.0.113.0/24',
  '224.0.0.0/3',
]) {
  const [address, bits] = range.split('/')
  blocked.addSubnet(address, Number(bits))
}
export function publicAddress(ip: string) {
  return !blocked.check(ip)
}
export function origin(value: string) {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    throw new WorkflowError('Enter the HTTPS address of your Odoo site.')
  }
  ensure(
    url.protocol === 'https:' &&
      !url.port &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      url.pathname === '/' &&
      /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(url.hostname),
    'Use a public HTTPS domain without a path or port.',
  )
  return url.origin
}
// Connect directly to the checked address, retaining the original TLS and HTTP hostname.
export async function transport(base: string) {
  const host = new URL(origin(base)).hostname
  const ip = await lookup(host, { family: 4 }).catch(() => null)
  ensure(ip && publicAddress(ip.address), 'Odoo needs a public IPv4 address.')
  return (payload: unknown) =>
    new Promise<unknown>((resolve, reject) => {
      const fail = () =>
        reject(
          new WorkflowError('Odoo response unavailable. Check history and Odoo before trying again.'),
        )
      const req = request(
        {
          hostname: ip.address,
          servername: host,
          agent: false,
          path: '/jsonrpc',
          method: 'POST',
          headers: { Host: host, 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(25000),
        },
        (res) => {
          const chunks: Buffer[] = []
          let size = 0
          res.on('error', fail)
          res.on('data', (part: Buffer) => {
            size += part.length
            if (size > 4 * 1024 * 1024) {
              res.destroy()
              fail()
            } else chunks.push(part)
          })
          res.on('end', () => {
            try {
              if (res.statusCode !== 200) return fail()
              resolve(JSON.parse(Buffer.concat(chunks).toString()))
            } catch {
              fail()
            }
          })
        },
      )
      req.on('error', fail)
      req.end(JSON.stringify(payload))
    })
}
const id = z.int().positive()
export const relation = z.tuple([id, z.string()])
const row = z.object({ id, display_name: z.string() })
const choice = (r: z.infer<typeof row>): Choice => ({ id: r.id, name: r.display_name })
export async function connect(
  profile: { database: string; login: string },
  secret: string,
  send: (payload: unknown) => Promise<unknown>,
) {
  let counter = 0
  async function rpc(service: string, method: string, args: unknown[]) {
    const requestId = ++counter
    const result = z
      .object({
        id: z.literal(requestId),
        result: z.unknown().optional(),
        error: z.object({ data: z.object({ message: z.string().optional() }).optional() }).optional(),
      })
      .parse(
        await send({ jsonrpc: '2.0', method: 'call', id: requestId, params: { service, method, args } }),
      )
    if (result.error) {
      const message = result.error.data?.message
        ?.split(secret)
        .join('[hidden]')
        .replace(/[\r\n]+/g, ' ')
        .slice(0, 300)
      throw new OdooRejection(
        message || 'Odoo rejected the request. Check permissions and accounting settings.',
      )
    }
    ensure(result.result !== undefined, 'Empty Odoo response. Check Odoo before retrying.')
    return result.result
  }
  const uid = await rpc('common', 'authenticate', [profile.database, profile.login, secret, {}])
  ensure(id.safeParse(uid).success, 'Odoo sign-in failed. Check database, login and API key.')
  const raw = (model: string, method: string, args: unknown[], kwargs: object) =>
    rpc('object', 'execute_kw', [profile.database, uid, secret, model, method, args, kwargs])
  const [user] = z
    .array(z.object({ company_ids: z.array(id) }))
    .parse(await raw('res.users', 'read', [[uid]], { fields: ['company_ids'] }))
  const companies = z
    .array(row)
    .parse(await raw('res.company', 'read', [user.company_ids], { fields: ['display_name'] }))
    .map(choice)
  function company(companyId: number) {
    const company = companies.find((c) => c.id === companyId)
    ensure(company, 'This login has no access to the selected Odoo company.')
    function call(
      model: string,
      method: string,
      args: unknown[],
      options: object = {},
      context: object = {},
    ) {
      return raw(model, method, args, {
        ...options,
        context: { ...context, allowed_company_ids: [companyId] },
      })
    }
    const search = (model: string, domain: unknown[], fields: string[], limit = 5001) =>
      call(model, 'search_read', [domain], { fields: ['display_name', ...fields], limit })
    async function partners(query: string, partner?: number) {
      const domain: unknown[] = [
        ['company_id', 'in', [false, companyId]],
        partner ? ['id', '=', partner] : ['name', 'ilike', query],
      ]
      return z
        .array(row)
        .parse(await search('res.partner', domain, [], 40))
        .map(choice)
    }
    async function catalogue(): Promise<Catalogue> {
      const [c] = z
        .array(z.object({ currency_id: relation }))
        .parse(await call('res.company', 'read', [[companyId]], { fields: ['currency_id'] }))
      const currency = { id: c.currency_id[0], name: c.currency_id[1] }
      const [money] = z
        .array(z.object({ rounding: z.number().positive() }))
        .parse(await call('res.currency', 'read', [[currency.id]], { fields: ['rounding'] }))
      const fields = z
        .record(z.string(), z.unknown())
        .parse(await call('account.account', 'fields_get', [], { attributes: ['type'] }))
      ensure(fields.company_ids || fields.company_id, 'Cannot determine Odoo account company scope.')
      const incomes = ['income', 'income_other'],
        expenses = ['expense', 'expense_depreciation', 'expense_direct_cost']
      const domain: unknown[] = [
        fields.company_ids ? ['company_ids', 'in', [companyId]] : ['company_id', '=', companyId],
        ['account_type', 'in', [...incomes, ...expenses]],
      ]
      if (fields.deprecated) domain.push(['deprecated', '=', false])
      if (fields.currency_id) domain.push(['currency_id', 'in', [false, currency.id]])
      const accounts = z
        .array(row.extend({ account_type: z.string() }))
        .max(5000)
        .parse(await search('account.account', domain, ['account_type']))
      const journals = z
        .array(
          row.extend({
            type: z.string(),
            inbound_payment_method_line_ids: z.array(id),
            outbound_payment_method_line_ids: z.array(id),
          }),
        )
        .parse(
          await search(
            'account.journal',
            [
              ['company_id', '=', companyId],
              ['currency_id', 'in', [false, currency.id]],
              ['type', 'in', ['sale', 'purchase', 'bank', 'cash']],
            ],
            ['type', 'inbound_payment_method_line_ids', 'outbound_payment_method_line_ids'],
          ),
        )
      const ids = journals.flatMap((j) => [
        ...j.inbound_payment_method_line_ids,
        ...j.outbound_payment_method_line_ids,
      ])
      const methods = ids.length
        ? z
            .array(row)
            .parse(await search('account.payment.method.line', [['id', 'in', ids]], []))
            .map(choice)
        : []
      return {
        company: company!,
        currency,
        rounding: money.rounding,
        income: accounts.filter((a) => incomes.includes(a.account_type)).map(choice),
        expense: accounts.filter((a) => expenses.includes(a.account_type)).map(choice),
        journals: journals.map((j) => ({
          ...choice(j),
          type: j.type,
          inbound: methods.filter((m) => j.inbound_payment_method_line_ids.includes(m.id)),
          outbound: methods.filter((m) => j.outbound_payment_method_line_ids.includes(m.id)),
        })),
      }
    }
    return { call, catalogue, partners }
  }
  return { companies, company }
}
export type Client = ReturnType<Awaited<ReturnType<typeof connect>>['company']>
export function destination(config: WorkflowConfig, cat: Catalogue) {
  const sale = config.kind.startsWith('out_')
  ensure(cat.company.id === config.company, 'Company mismatch.')
  const journal = cat.journals.find(
    (j) => j.id === config.journal && j.type === (sale ? 'sale' : 'purchase'),
  )
  const account = (sale ? cat.income : cat.expense).find((a) => a.id === config.account)
  ensure(journal && account, 'Choose a matching journal and income or expense account in this company.')
  if (config.paymentJournal || config.method) {
    const bank = cat.journals.find(
      (j) => j.id === config.paymentJournal && ['bank', 'cash'].includes(j.type),
    )
    const direction = ['out_invoice', 'in_refund'].includes(config.kind) ? 'inbound' : 'outbound'
    ensure(
      bank && bank[direction].some((m) => m.id === config.method),
      'Choose a valid payment journal and payment method for this direction.',
    )
  }
  return { companyName: cat.company.name, accountName: account.name, journalName: journal.name }
}
