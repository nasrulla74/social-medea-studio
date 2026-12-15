import { recordGeneration } from '../ai/usage'
import { extractionId, accountingFormat, validateFormat } from '@social-medea/shared-types'
import { BadRequestException, Body, Controller, Header, Inject, Post } from '@nestjs/common'
import { createHash, randomUUID } from 'node:crypto'
import { z } from 'zod'
import { DatabaseService } from '../database/database.service'
import { success } from '../common/api-response'
import { WorkspaceAccess } from '../common/context/workspace-access.decorator'
import { WorkspacePermission } from '../common/context/workspace-permissions'
import { getWorkspaceContext } from '../common/context/workspace-context'
import { seal, unseal } from '../ai/credentials'
import { connect, destination, ensure, origin, transport, WorkflowError, OdooRejection } from './odoo'
import { createMissing, preflight, postDocument, resolveProducts } from './posting'
import { extractReview } from './extraction'
import * as s from './schemas'

const maps = z.array(s.mapping.omit({ connectionId: true, connectionRevision: true }))
const actions = z.discriminatedUnion('op', [
  z.strictObject({ op: z.literal('list') }),
  s.profile.extend({ op: z.literal('profile') }),
  z.strictObject({ op: z.literal('companies'), ...s.connection }),
  s.mapping.extend({ op: z.literal('map') }),
  s.scope.extend({ op: z.literal('catalogue') }),
  s.scope.extend({ op: z.literal('partners'), query: z.string().max(120) }),
  s.save.extend({ op: z.literal('save') }),
  s.identity.extend({ op: z.literal('archive'), archived: z.boolean() }),
  z.strictObject({ op: z.literal('history'), id: z.uuid() }),
  s.extract.extend({ op: z.literal('extract') }),
  s.posting.extend({ billingId: z.uuid().optional(), op: z.literal('post') }),
])
function workflow(row: { config: unknown; id: string; revision: number; archived: boolean }) {
  const { companyName, journalName, accountName, partnerName, ...config } = s.snapshot.parse(row.config)
  return {
    id: row.id,
    revision: row.revision,
    archived: row.archived,
    config,
    companyName,
    journalName,
    accountName,
    partnerName,
  }
}
function reason(e: unknown) {
  return e instanceof WorkflowError
    ? e.message
    : 'Invalid response or service unavailable. Check the connection and permissions.'
}
@Controller('workflows')
@WorkspaceAccess()
export class WorkflowsController {
  // Serialize lookup and creation for concurrent requests to this API instance.
  private readonly postingCompanies = new Set<string>()
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}
  @Post()
  @WorkspacePermission('admin')
  @Header('Cache-Control', 'no-store')
  async execute(@Body() body: unknown) {
    const parsed = actions.safeParse(body)
    if (!parsed.success)
      throw new BadRequestException(
        'Check workflow fields or file format. Use PNG or JPEG up to 5 MiB per image.',
      )
    try {
      return success(await this.handle(parsed.data))
    } catch (e) {
      throw new BadRequestException(reason(e))
    }
  }
  private async handle(a: z.infer<typeof actions>) {
    const { workspaceId, userId } = getWorkspaceContext(),
      db = this.db
    const profileKey = (id: string) => workspaceId + ':odoo:' + id
    if (a.op === 'list') {
      const [profiles, rows, providers] = await Promise.all([
        db.odooConnection.findMany({
          where: { workspaceId },
          select: {
            name: true,
            id: true,
            revision: true,
            origin: true,
            login: true,
            database: true,
            mappings: true,
          },
          orderBy: { name: 'asc' },
        }),
        db.accountingWorkflow.findMany({ where: { workspaceId } }),
        db.aiConnection.findMany({
          where: { workspaceId, active: true },
          select: { id: true, name: true, provider: true, model: true },
        }),
      ])
      return { profiles, workflows: rows.map(workflow), providers }
    }
    if (a.op === 'profile') {
      const id = a.id ?? randomUUID()
      const old = await db.odooConnection.findFirst({ where: { id, workspaceId } })
      ensure(!a.id || (old && old.revision === a.revision), 'Connection changed. Refresh first.')
      const base = origin(a.origin)
      const moved = old && (old.origin !== base || old.database !== a.database)
      if (moved || (old && old.login !== a.login)) {
        ensure(a.secret, 'Re-enter the API key when changing the Odoo destination or login.')
        if (moved) {
          ensure(
            !old || !maps.parse(old.mappings).length,
            'Create a new connection to preserve existing company mappings.',
          )
          ensure(
            !(await db.accountingWorkflow.findFirst({
              where: { workspaceId, config: { path: ['connectionId'], equals: id } },
            })),
            'Create a new connection to preserve the destination of saved workflows.',
          )
        }
      }
      const secret = a.secret || (old && unseal(old.credential, profileKey(id)))
      ensure(secret, 'Enter an Odoo API key or password.')
      const session = await connect(a, secret, await transport(base))
      ensure(session.companies.length, 'No accessible Odoo companies.')
      // Rotate the identity on a move so stale workflow IDs cannot target another database.
      const nextId = moved ? randomUUID() : id
      const data = {
        name: a.name,
        login: a.login,
        database: a.database,
        origin: base,
        credential: seal(secret, profileKey(nextId)),
      }
      if (old)
        ensure(
          (
            await db.odooConnection.updateMany({
              where: { workspaceId, id, revision: old.revision },
              data: { ...data, id: nextId, revision: { increment: 1 } },
            })
          ).count,
          'Connection changed. Refresh first.',
        )
      else {
        ensure(
          !(await db.odooConnection.findFirst({
            where: { workspaceId, origin: base, database: a.database, login: a.login },
          })),
          'This Odoo login already exists.',
        )
        await db.odooConnection.create({ data: { ...data, id, workspaceId, mappings: [] } })
      }
      return { id: nextId }
    }
    if (a.op === 'history')
      return db.workflowRun.findMany({
        where: { workspaceId, workflowId: a.id },
        orderBy: { createdAt: 'desc' },
        take: 100,
        select: {
          id: true,
          createdAt: true,
          stage: true,
          message: true,
          reference: true,
          moveId: true,
          snapshot: true,
        },
      })
    if (a.op === 'archive') {
      ensure(
        (
          await db.accountingWorkflow.updateMany({
            where: { workspaceId, id: a.id, revision: a.revision },
            data: { archived: a.archived, revision: { increment: 1 } },
          })
        ).count,
        'Workflow changed. Refresh first.',
      )
      return { ok: true }
    }
    const saved =
      a.op === 'extract' || a.op === 'post'
        ? await db.accountingWorkflow.findFirst({
            where: { workspaceId, id: a.id, revision: a.revision, archived: false },
          })
        : null
    const config = a.op === 'save' ? a.config : saved ? workflow(saved).config : null
    const link = 'connectionId' in a ? a : config
    ensure(link, 'Workflow has changed or is archived. Refresh first.')
    const profile = await db.odooConnection.findFirst({
      where: { workspaceId, id: link.connectionId, revision: a.connectionRevision },
    })
    ensure(profile, 'Odoo connection changed. Refresh first.')
    if (a.op === 'extract') {
      ensure(config && !config.manualExtraction, 'Select an AI connection in workflow configuration.')
      let aiId = config.aiId
      if (!aiId) {
        const active = await db.aiConnection.findMany({
          where: { workspaceId, active: true, provider: 'openai' },
          select: { id: true, name: true, provider: true },
        })
        aiId = extractionId(config, active)
        ensure(aiId && aiId === a.automaticId, 'Automatic AI connection changed. Refresh workflows.')
      }
      const ai = await db.aiConnection.findFirst({
        where: { workspaceId, id: aiId, active: true },
      })
      ensure(ai, 'AI connection unavailable.')
      const template =
        config.outputFormat ??
        accountingFormat(config.kind, {
          account: '#' + config.account,
          journal: '#' + config.journal,
          bank: config.paymentJournal ? '#' + config.paymentJournal : '',
          method: config.method ? '#' + config.method : '',
        })
      const review = await extractReview(ai, template, config.prompt, a)
      await recordGeneration(db, ai, 'Extraction')
      return review
    }
    const session = await connect(
      profile,
      unseal(profile.credential, profileKey(profile.id)),
      await transport(profile.origin),
    )
    if (a.op === 'companies') return session.companies
    ensure('company' in link, 'Select a company.')
    const client = session.company(link.company)
    if (a.op === 'partners') return client.partners(a.query)
    const cat = await client.catalogue()
    if (a.op === 'catalogue') return cat
    if (a.op === 'map') {
      ensure(
        (!a.income || cat.income.some((r) => r.id === a.income)) &&
          (!a.expense || cat.expense.some((r) => r.id === a.expense)),
        'Invalid company account mapping.',
      )
      const mappings = maps.parse(profile.mappings).filter((m) => m.company !== a.company)
      mappings.push({ company: a.company, income: a.income, expense: a.expense })
      ensure(
        (
          await db.odooConnection.updateMany({
            where: { id: profile.id, workspaceId, revision: a.connectionRevision },
            data: { mappings, revision: { increment: 1 } },
          })
        ).count,
        'Connection changed. Refresh first.',
      )
      return { ok: true }
    }
    ensure(config, 'Missing workflow.')
    const labels = destination(config, cat)
    if (a.op === 'save') {
      if (config.outputFormat) {
        try {
          validateFormat(config.outputFormat)
        } catch (e) {
          throw new WorkflowError(e instanceof Error ? e.message : 'Invalid output format.')
        }
      }
      ensure(!(config.manualExtraction && config.aiId), 'Choose manual entry or an AI connection.')
      if (config.aiId)
        ensure(
          await db.aiConnection.findFirst({ where: { workspaceId, id: config.aiId, active: true } }),
          'Choose an active AI connection.',
        )
      const partnerName = config.partner ? (await client.partners('', config.partner))[0]?.name : ''
      ensure(!config.partner || partnerName, 'Partner unavailable in this company.')
      const data = { config: { ...config, ...labels, partnerName } }
      if (!a.id)
        return { id: (await db.accountingWorkflow.create({ data: { workspaceId, ...data } })).id }
      ensure(
        a.revision &&
          (
            await db.accountingWorkflow.updateMany({
              where: { workspaceId, id: a.id, revision: a.revision },
              data: { ...data, revision: { increment: 1 } },
            })
          ).count,
        'Workflow changed. Refresh first.',
      )
      return { id: a.id }
    }
    ensure(a.op === 'post' && saved, 'Missing workflow.')
    if (a.billingId) {
      const invoice = await db.billingInvoice.findFirst({ where: { workspaceId, id: a.billingId } })
      ensure(
        invoice &&
          config.kind === 'out_invoice' &&
          invoice.customer === a.partner &&
          invoice.reference === a.reference &&
          invoice.amount / 100 === a.total &&
          invoice.currency === a.currency &&
          invoice.issued === a.date &&
          invoice.due === a.due &&
          !a.payment,
        'Check invoice and customer before posting.',
      )
    }
    ensure(!config.outputFormat || a.lines, 'Update the desktop to post formatted product lines.')
    const scope = JSON.stringify([profile.origin, profile.database, config.company])
    ensure(
      !this.postingCompanies.has(scope),
      'Another posting is in progress for this company. Try again shortly.',
    )
    this.postingCompanies.add(scope)
    try {
      const partner = await preflight(client, config, cat, a)
      const products = await resolveProducts(client, config, a)
      const fingerprintFor = (partnerKey: string | number) =>
        createHash('sha256')
          .update(
            JSON.stringify([
              profile.origin,
              profile.database,
              config.company,
              config.kind,
              partnerKey,
              a.reference.toLowerCase(),
            ]),
          )
          .digest('hex')
      const id = randomUUID()
      let stage = 'Preparing partner and products',
        moveId: number | undefined
      const record = {
        id,
        workspaceId,
        userId,
        workflowId: saved.id,
        billingId: a.billingId,
        fingerprint: fingerprintFor(partner.id ?? partner.name.toLowerCase()),
        reference: a.reference,
        stage,
        message: 'Check Odoo before retrying interrupted operations.',
        snapshot: {
          ...config,
          ...labels,
          partnerName: partner.name,
          total: a.total,
          ...(a.lines ? { lines: a.lines } : {}),
          currency: a.currency,
          revision: saved.revision,
          payment: a.payment,
          attachmentCount: a.files.length + Number(!!a.note),
        },
      }
      ensure(
        (await db.workflowRun.createMany({ data: [record], skipDuplicates: true })).count,
        'This reference was already submitted. Check history and Odoo.',
      )
      try {
        const partnerId = await createMissing(client, config, a, partner, products)
        await db.workflowRun.update({
          where: { id },
          data: {
            stage: 'Creating draft',
            fingerprint: fingerprintFor(partnerId),
            snapshot: { ...record.snapshot, partner: partnerId },
          },
        })
        stage = 'Creating draft'
        const result = await postDocument(
          client,
          config,
          cat,
          { ...a, partner: partnerId },
          async (next, move) => {
            stage = next
            if (move) moveId = move
            await db.workflowRun.update({ where: { id }, data: { stage, moveId } })
          },
          products,
        )
        await db.workflowRun.update({ where: { id }, data: { ...result, stage: 'Posted' } })
        return result
      } catch (e) {
        if (
          (stage === 'Creating draft' || stage === 'Preparing partner and products') &&
          e instanceof OdooRejection
        ) {
          // Odoo rejected this create. Previously created records can be reused on retry.
          await db.workflowRun.update({
            where: { id },
            data: { stage: 'Rejected', message: reason(e), fingerprint: 'rejected:' + id },
          })
          throw e
        }
        const message =
          stage +
          ' · ' +
          reason(e) +
          (moveId ? ' Check Odoo document #' + moveId + '.' : ' Check Odoo for this reference.') +
          ' Do not resubmit.'
        await db.workflowRun.update({ where: { id }, data: { moveId, stage: 'Needs review', message } })
        throw new WorkflowError(message)
      }
    } finally {
      this.postingCompanies.delete(scope)
    }
  }
}
