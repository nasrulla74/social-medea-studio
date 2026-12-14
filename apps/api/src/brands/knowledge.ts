import { z } from 'zod'
import type { BrandKnowledge } from '@social-medea/shared-types'
import { BadRequestException } from '@nestjs/common'

const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .refine((s) => !s.includes('\0'))
const required = (max: number) => text(max).refine(Boolean)
const terms = z.array(required(150)).max(40)
export const knowledgeSchema = z
  .strictObject({
    business: text(5000),
    offerings: z
      .array(
        z.strictObject({
          kind: z.enum(['Product', 'Service']),
          name: required(150),
          description: text(2000),
          price: z.string().regex(/^(?:\d{1,10}(?:\.\d{1,2})?)?$/),
          currency: z.string().regex(/^[A-Z]{3}$/),
        }),
      )
      .max(100),
    faqs: z.array(z.strictObject({ question: required(500), answer: required(3000) })).max(100),
    documents: z
      .array(z.strictObject({ title: required(180), text: required(40000), allowAI: z.boolean() }))
      .max(30),
    instructions: text(5000),
    pillars: terms,
    approved: terms,
    prohibited: terms,
  })
  .superRefine((v, ctx) => {
    if (JSON.stringify(v).length > 400000)
      ctx.addIssue({ code: 'custom', message: 'Knowledge exceeds 400,000 characters.' })
    if (
      v.approved.some((word) => v.prohibited.some((other) => word.toLowerCase() === other.toLowerCase()))
    )
      ctx.addIssue({ code: 'custom', message: 'A term cannot be both approved and prohibited.' })
  })
export const identity = z.strictObject({ clientId: z.uuid(), brandId: z.uuid() })
export const updateKnowledge = identity.extend({
  updatedAt: z.iso.datetime(),
  knowledge: knowledgeSchema,
})
export function readKnowledge(record: { voice: unknown; contentGuidelines: unknown }): BrandKnowledge {
  const guidelines = record.contentGuidelines as Record<string, unknown> | null
  const voice = record.voice as Record<string, unknown> | null
  const result = knowledgeSchema.safeParse({
    business: '',
    offerings: [],
    faqs: [],
    documents: [],
    ...(guidelines?.knowledge as object),
    instructions: guidelines?.additionalInstructions ?? '',
    pillars: guidelines?.contentPillars ?? [],
    approved: voice?.preferredWords ?? [],
    prohibited: voice?.prohibitedWords ?? [],
  })
  if (!result.success)
    throw new BadRequestException('Invalid stored knowledge. Review this brand before editing.')
  return result.data
}
export function aiKnowledge(k: BrandKnowledge) {
  return {
    business: k.business,
    offerings: k.offerings,
    faqs: k.faqs,
    documents: k.documents.filter((d) => d.allowAI).map(({ title, text }) => ({ title, text })),
  }
}
