import { recordGeneration } from '../ai/usage'
import {
  Injectable,
  Inject,
  NotFoundException,
  ConflictException,
} from '@nestjs/common'

import type { Prisma } from '@social-medea/database'
import { z } from 'zod'

import { DatabaseService } from '../database/database.service'
import { WorkspaceCounterService } from '../database/workspace-counter.service'
import { ClientsRepository } from '../clients/clients.repository'

import { getWorkspaceId, getUserId } from '../common/context/workspace-context'

import { lockWritableClient } from '../common/context/client-write'
import { validate } from '../common/validation/validate'
import { brandSchema } from '../common/validation/brand.schema'
import { generateText } from '../ai/models'
import { unseal } from '../ai/credentials'
import { generation, brandPrompt, parseReport } from './intelligence'
import { identity, updateKnowledge, readKnowledge, aiKnowledge } from './knowledge'
import { mapBrand } from './brands.mapper'

const listSchema = z.strictObject({
  includeArchived: z.enum(['true', 'false'])
    .default('false')
    .transform(value => value === 'true'),
})

@Injectable()
export class BrandsService {
  constructor(
    @Inject(DatabaseService)
    private readonly database: DatabaseService,

    @Inject(WorkspaceCounterService)
    private readonly counters: WorkspaceCounterService,

    @Inject(ClientsRepository)
    private readonly clients: ClientsRepository
  ) {}

  async knowledge(input:unknown) {
    const {clientId,brandId}=validate(identity,input)
    const record=await this.find(clientId,brandId)
    return {updatedAt:record.updatedAt.toISOString(),knowledge:readKnowledge(record)}
  }

  async saveKnowledge(input:unknown) {
    const {clientId,brandId,updatedAt,knowledge}=validate(updateKnowledge,input)
    const workspaceId=getWorkspaceId()
    return this.database.$transaction(async tx=>{
      await lockWritableClient(tx,clientId)
      const record=await this.find(clientId,brandId,tx)
      if(record.archivedAt||record.updatedAt.toISOString()!==updatedAt)
        throw new ConflictException('Brand changed or archived. Reopen knowledge before saving.')
      const {instructions,pillars,approved,prohibited,...reference}=knowledge
      const saved=await tx.brand.update({
        where:{workspaceId_id:{workspaceId,id:brandId},clientId},
        data:{
          updatedBy:getUserId(),
          voice:{tones:[],personality:[],writingStyle:null,guidelines:null,exampleMessages:[],...record.voice as Prisma.JsonObject,preferredWords:approved,prohibitedWords:prohibited},
          contentGuidelines:{preferredTopics:[],prohibitedTopics:[],keywords:[],hashtags:[],contentLanguages:[],callToActionExamples:[],...record.contentGuidelines as Prisma.JsonObject,contentPillars:pillars,additionalInstructions:instructions||null,knowledge:reference},
        },
        select:{updatedAt:true}
      })
      return {updatedAt:saved.updatedAt.toISOString()}
    })
  }

  async analyze(input: unknown) {
    const {clientId,brandId,connectionId,updatedAt,brief,includeKnowledge} = validate(generation,input)
    const workspaceId = getWorkspaceId()
    const record = await this.database.brand.findFirst({
      where: {workspaceId, clientId, id:brandId, archivedAt:null, client:{archivedAt:null}},
    })
    if (!record || record.updatedAt.toISOString() !== updatedAt)
      throw new ConflictException('Brand unavailable or changed. Refresh before generating.')
    const ai = await this.database.aiConnection.findFirst({
      where:{workspaceId,id:connectionId,active:true},
    })
    if (!ai) throw new NotFoundException('Select an active AI connection.')
    const provider = z.enum(['openai','google','anthropic','openrouter']).parse(ai.provider)
    const key = unseal(ai.credential,workspaceId+':'+ai.id+':'+provider)
    const report = parseReport(await generateText(provider,key,ai.model,brandPrompt(mapBrand(record),brief,includeKnowledge?aiKnowledge(readKnowledge(record)):undefined)))
    await recordGeneration(this.database, ai, 'Brand analysis')
    return report
  }

  async directory() {
    const workspaceId = getWorkspaceId()
    const clients = await this.database.client.findMany({
      where: { workspaceId, archivedAt: null },
      select: {
        id: true, name: true, code: true,
        brands: { where: { workspaceId }, orderBy: { name: 'asc' } },
      },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    })
    return clients.map(client => ({ ...client, brands: client.brands.map(mapBrand) }))
  }

  async find(
    clientId: string,
    id: string,
    db: Prisma.TransactionClient = this.database
  ) {
    const brand = await db.brand.findFirst({
      where: {
        workspaceId: getWorkspaceId(),
        clientId,
        id,
      },
    })

    if (!brand) {
      throw new NotFoundException({
        code: 'NOT_FOUND',
        message: 'Brand could not be found.',
      })
    }

    return brand
  }

  async list(clientId: string, input: unknown) {
    const query = validate(listSchema, input)

    await this.clients.find(clientId)

    const records = await this.database.brand.findMany({
      where: {
        workspaceId: getWorkspaceId(),
        clientId,
        ...(!query.includeArchived
          ? { archivedAt: null }
          : {}),
      },

      orderBy: [
        { isPrimary: 'desc' },
        { name: 'asc' },
        { id: 'asc' },
      ],
    })

    return records.map(mapBrand)
  }

  async get(clientId: string, id: string) {
    return mapBrand(await this.find(clientId, id))
  }

  private async disablePublishing(
    tx: Prisma.TransactionClient,
    clientId: string,
    brandId: string
  ) {
    await tx.socialAccount.updateMany({
      where: {
        workspaceId: getWorkspaceId(),
        clientId,
        brandId,
        publishingEnabled: true,
      },

      data: {
        publishingEnabled: false,
        updatedBy: getUserId(),
      },
    })
  }

  async save(
    clientId: string,
    input: unknown,
    id?: string
  ) {
    const request = validate(brandSchema, input)

    return this.database.$transaction(async tx => {
      await lockWritableClient(tx, clientId)

      const record = id
        ? await this.find(clientId, id, tx)
        : null

      if (request.expectedUpdatedAt && record?.updatedAt.toISOString() !== request.expectedUpdatedAt)
        throw new ConflictException('Brand changed since analysis. Refresh and generate again.')

      if (record?.archivedAt) {
        throw new ConflictException({
          code: 'RESOURCE_ARCHIVED',
          message: 'Restore this brand before editing.',
        })
      }

      const existing = record ? mapBrand(record) : null

      const identity = existing?.visualIdentity
      const voice = existing?.voice
      const guidelines = existing?.contentGuidelines

      const visualIdentity = {
        logos: {
          primaryUrl: request.logoUrl,
          secondaryUrl: identity?.logos.secondaryUrl ?? null,
          iconUrl: identity?.logos.iconUrl ?? null,
          lightUrl: identity?.logos.lightUrl ?? null,
          darkUrl: identity?.logos.darkUrl ?? null,
        },

        primaryColor: request.primaryColor
          ? {
              name:
                identity?.primaryColor?.hex === request.primaryColor
                  ? identity.primaryColor.name
                  : 'Primary',
              hex: request.primaryColor,
            }
          : null,

        secondaryColor: request.secondaryColor
          ? {
              name:
                identity?.secondaryColor?.hex === request.secondaryColor
                  ? identity.secondaryColor.name
                  : 'Secondary',
              hex: request.secondaryColor,
            }
          : null,

        accentColors: identity?.accentColors ?? [],

        typography: {
          headingFont: request.headingFont,
          bodyFont: request.bodyFont,
          accentFont: identity?.typography.accentFont ?? null,
        },

        visualStyle: request.visualStyle,
        guidelinesUrl: request.guidelinesUrl,
      }

      const brandVoice = {
        tones: [...new Set(request.tones)],
        personality: voice?.personality ?? [],
        writingStyle: request.writingStyle,
        guidelines: request.voiceGuidelines,
        preferredWords: voice?.preferredWords ?? [],
        prohibitedWords: voice?.prohibitedWords ?? [],
        exampleMessages: voice?.exampleMessages ?? [],
      }

      const contentGuidelines = {
        ...record?.contentGuidelines as Prisma.JsonObject,
        contentPillars: request.contentPillars ?? guidelines?.contentPillars ?? [],
        preferredTopics: request.preferredTopics ?? guidelines?.preferredTopics ?? [],
        prohibitedTopics: request.prohibitedTopics ?? guidelines?.prohibitedTopics ?? [],
        keywords: request.keywords ?? guidelines?.keywords ?? [],
        hashtags: request.hashtags ?? guidelines?.hashtags ?? [],
        contentLanguages: request.contentLanguages ?? guidelines?.contentLanguages ?? [],
        callToActionExamples:
          guidelines?.callToActionExamples ?? [],
        additionalInstructions: request.contentInstructions,
      }

      const data = {
        ...(request.audiences ? { audiences: request.audiences } : {}),
        name: request.name,
        tagline: request.tagline,
        description: request.description,
        industry: request.industry,
        status: request.status,
        website: request.website,
        mission: request.mission,
        vision: request.vision,
        values: [...new Set(request.values)],

        visualIdentity:
          visualIdentity as unknown as Prisma.InputJsonValue,

        voice:
          brandVoice as unknown as Prisma.InputJsonValue,

        contentGuidelines:
          contentGuidelines as Prisma.InputJsonValue,

        isPrimary: request.isPrimary,
        tags: [...new Set(request.tags)],
        updatedBy: getUserId(),
      }

      if (request.isPrimary) {
        await tx.brand.updateMany({
          where: {
            workspaceId: getWorkspaceId(),
            clientId,
            isPrimary: true,
            ...(id ? { id: { not: id } } : {}),
          },

          data: {
            isPrimary: false,
            updatedBy: getUserId(),
          },
        })
      }

      const saved = id
        ? await tx.brand.update({
            where: {
              workspaceId_id: { workspaceId: getWorkspaceId(), id },
              clientId,
            },
            data,
          })
        : await tx.brand.create({
            data: {
              ...data,
              workspaceId: getWorkspaceId(),
              clientId,

              code: await this.counters.next(
                getWorkspaceId(), 'brand', tx
              ),

              audiences: request.audiences ?? [],
              createdBy: getUserId(),
            },
          })

      if (saved.status !== 'active') {
        await this.disablePublishing(
          tx, clientId, saved.id
        )
      }

      return mapBrand(saved)
    })
  }

  async archive(
    clientId: string,
    id: string,
    archived: boolean
  ) {
    return this.database.$transaction(async tx => {
      await lockWritableClient(tx, clientId)

      const brand = await this.find(clientId, id, tx)

      if (Boolean(brand.archivedAt) === archived) {
        return mapBrand(brand)
      }

      const saved = await tx.brand.update({
        where: {
          workspaceId_id: { workspaceId: getWorkspaceId(), id },
          clientId,
        },

        data: {
          status: archived ? 'archived' : 'inactive',
          archivedAt: archived ? new Date() : null,
          archivedBy: archived ? getUserId() : null,
          isPrimary: false,
          updatedBy: getUserId(),
        },
      })

      await this.disablePublishing(tx, clientId, id)

      return mapBrand(saved)
    })
  }
}
