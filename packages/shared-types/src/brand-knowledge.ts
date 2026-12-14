export interface BrandKnowledge {
  business: string
  offerings: {
    kind: 'Product' | 'Service'
    name: string
    description: string
    price: string
    currency: string
  }[]
  faqs: { question: string; answer: string }[]
  documents: { title: string; text: string; allowAI: boolean }[]
  instructions: string
  pillars: string[]
  approved: string[]
  prohibited: string[]
}
