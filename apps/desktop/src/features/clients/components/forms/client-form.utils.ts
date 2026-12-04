import type {
  Client,
  CreateClientRequest,
} from '@social-medea/shared-types'

import type {
  CreateClientInput,
} from '../../schemas/client-request.schema'

import {
  MOCK_REGIONAL_DEFAULTS,
} from '../../mocks/mock-config'

export function createClientFormDefaults(
  client?: Client
): CreateClientInput {
  return {
    name: client?.name ?? '',
    type: client?.type ?? 'business',
    industry: client?.industry ?? null,

    legalName: client?.legalName ?? '',
    registrationNumber: client?.registrationNumber ?? '',
    taxNumber: client?.taxNumber ?? '',
    description: client?.description ?? '',
    logoUrl: client?.logoUrl ?? '',

    email: client?.email ?? '',
    phone: client?.phone ?? '',
    website: client?.website ?? '',

    address: {
      addressLine1: client?.address?.addressLine1 ?? '',
      addressLine2: client?.address?.addressLine2 ?? '',
      city: client?.address?.city ?? '',
      state: client?.address?.state ?? '',
      postalCode: client?.address?.postalCode ?? '',
      countryCode: client
        ? client.address?.countryCode ?? ''
        : 'MV',
    },

    currencyCode:
      client?.currencyCode ??
      MOCK_REGIONAL_DEFAULTS.currencyCode,

    timezone:
      client?.timezone ??
      MOCK_REGIONAL_DEFAULTS.timezone,

    languageCode:
      client?.languageCode ??
      MOCK_REGIONAL_DEFAULTS.languageCode,

    accountManagerId: client?.accountManagerId ?? '',
    onboardingDate: client?.onboardingDate ?? '',
    tags: [...(client?.tags ?? [])],
  }
}

export function parseClientTags(
  value: string
): string[] {
  return [...new Set(
    value
      .split(',')
      .map((tag) => tag.trim())
      .filter(Boolean)
  )]
}

export function normalizeClientFormRequest(
  request: CreateClientRequest
): CreateClientRequest {
  const address = request.address

  return {
    ...request,
    address:
      address &&
      Object.values(address).some(Boolean)
        ? address
        : null,
  }
}
