import type { Platform } from './content.js'
export const campaignStates = ['Planning', 'Active', 'Paused', 'Completed'] as const
export interface CampaignInput {
  brandId: string
  name: string
  objective: string
  audience: string
  brief: string
  platforms: Platform[]
  start: string
  end: string
  status: (typeof campaignStates)[number]
  budget: number
  currency: string
  metric: string
  target: number
  actual: number
}
export interface Campaign extends CampaignInput {
  id: string
  revision: number
  archived: boolean
}
export type CampaignOption = Pick<Campaign, 'id' | 'brandId' | 'name' | 'archived'>
export interface CampaignPost {
  id: string
  caption: string
  platform: Platform
  status: string
  day: string | null
  _count: { slots: number }
}
export interface CampaignDetail extends Campaign {
  _count?: { metrics: number }
  expenses: { id: string; day: string; label: string; amount: number; voided: boolean }[]
  posts: CampaignPost[]
}
export interface CampaignRow extends CampaignOption {
  status: Campaign['status']
  start: string
  end: string
  budget: number
  currency: string
  spent: number
  _count: { posts: number }
}
