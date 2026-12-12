import { BadRequestException, Body, Controller, Get, Inject, Module, NotFoundException, Param, Patch, Post, ServiceUnavailableException } from '@nestjs/common'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { DatabaseService } from '../database/database.service'
import { WorkspaceAccess } from '../common/context/workspace-access.decorator'
import { WorkspacePermission } from '../common/context/workspace-permissions'
import { getWorkspaceId } from '../common/context/workspace-context'
import { success } from '../common/api-response'
import { seal, unseal } from './credentials'
const endpoints = { openai: 'https://api.openai.com/v1/models', anthropic: 'https://api.anthropic.com/v1/models', google: 'https://generativelanguage.googleapis.com/v1beta/models', openrouter: 'https://openrouter.ai/api/v1/models' } as const
const connection = z.object({ name: z.string().trim().min(1).max(120), provider: z.enum(['openai','anthropic','google','openrouter']), model: z.string().trim().min(1).max(200), apiKey: z.string().trim().min(1).max(4096).optional(), active: z.boolean() }).strict()
const agent = z.object({ name: z.string().trim().min(1).max(120), description: z.string().max(1000), connectionId: z.string().uuid(), model: z.string().trim().min(1).max(200), prompt: z.string().trim().min(1).max(30000), active: z.boolean() }).strict()
function parse<T>(schema: z.ZodType<T>, body: unknown): T { const result = schema.safeParse(body); if (!result.success) throw new BadRequestException('Invalid AI configuration.'); return result.data }
const publicConnection = { id:true, name:true, provider:true, model:true, active:true, updatedAt:true } as const
@Controller('ai-connections')
@WorkspaceAccess()
class ConnectionsController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}
  @Get() @WorkspacePermission('admin')
  async list() { return success(await this.db.aiConnection.findMany({where:{workspaceId:getWorkspaceId()},select:publicConnection,orderBy:{name:'asc'}})) }
  @Post() @WorkspacePermission('admin')
  async create(@Body() body:unknown) {
    const {apiKey,...data}=parse(connection,body); if (!apiKey) throw new BadRequestException('API key is required.')
    const workspaceId=getWorkspaceId(), id=randomUUID()
    return success(await this.db.aiConnection.create({data:{...data,id,workspaceId,credential:seal(apiKey,`${workspaceId}:${id}:${data.provider}`)},select:publicConnection}))
  }
  @Patch(':id') @WorkspacePermission('admin')
  async update(@Param('id') id:string,@Body() body:unknown) {
    const workspaceId=getWorkspaceId(), {apiKey,...data}=parse(connection,body)
    const old=await this.db.aiConnection.findUnique({where:{workspaceId_id:{workspaceId,id}}})
    if (!old) throw new NotFoundException('Connection not found.')
    if (old.provider!==data.provider) throw new BadRequestException('Create a new connection to change provider.')
    return success(await this.db.aiConnection.update({where:{workspaceId_id:{workspaceId,id}},data:{...data,...(apiKey?{credential:seal(apiKey,`${workspaceId}:${id}:${data.provider}`)}:{})},select:publicConnection}))
  }
  @Post(':id/test') @WorkspacePermission('admin')
  async test(@Param('id') id:string) {
    const workspaceId=getWorkspaceId(), row=await this.db.aiConnection.findUnique({where:{workspaceId_id:{workspaceId,id}}})
    if (!row) throw new NotFoundException('Connection not found.')
    if (!row.active) throw new BadRequestException('Connection is inactive.')
    const provider=connection.shape.provider.parse(row.provider)
    try {
      const secret=unseal(row.credential,`${workspaceId}:${id}:${provider}`)
      const headers:Record<string,string>=provider==='anthropic'?{'x-api-key':secret,'anthropic-version':'2023-06-01'}:provider==='google'?{'x-goog-api-key':secret}:{Authorization:`Bearer ${secret}`}
      const response=await fetch(endpoints[provider],{headers,redirect:'error',signal:AbortSignal.timeout(8000)})
      await response.body?.cancel()
      return success({connected:response.ok,status:response.status})
    } catch { throw new ServiceUnavailableException('Provider test failed. Check credentials and network.') }
  }
}
@Controller('ai-agents') @WorkspaceAccess()
class AgentsController {
  constructor(@Inject(DatabaseService) private readonly db:DatabaseService) {}
  @Get() @WorkspacePermission('admin')
  async list(){return success(await this.db.aiAgent.findMany({where:{workspaceId:getWorkspaceId()},orderBy:{name:'asc'}}))}
  @Post() @WorkspacePermission('admin')
  async create(@Body() body:unknown){const data=parse(agent,body),workspaceId=getWorkspaceId(); await this.check(workspaceId,data.connectionId); return success(await this.db.aiAgent.create({data:{...data,workspaceId}}))}
  @Patch(':id') @WorkspacePermission('admin')
  async update(@Param('id') id:string,@Body() body:unknown){const data=parse(agent,body),workspaceId=getWorkspaceId(); await this.check(workspaceId,data.connectionId); if(!await this.db.aiAgent.findUnique({where:{workspaceId_id:{workspaceId,id}}})) throw new NotFoundException('Agent not found.'); return success(await this.db.aiAgent.update({where:{workspaceId_id:{workspaceId,id}},data}))}
  private async check(workspaceId:string,id:string){if(!await this.db.aiConnection.findUnique({where:{workspaceId_id:{workspaceId,id}}})) throw new BadRequestException('Invalid connection.')}
}
@Module({controllers:[ConnectionsController,AgentsController]})
export class AiModule {}
