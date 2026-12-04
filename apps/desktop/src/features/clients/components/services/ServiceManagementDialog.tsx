import { useState } from 'react'
import type { FormEvent } from 'react'

import {
  SERVICE_CATEGORIES,
  BILLING_CYCLES,
  CLIENT_SERVICE_STATUSES,
} from '@social-medea/shared-types'

import type {
  Service,
  ServicePackage,
  ClientService,
  ClientSubscription,
} from '@social-medea/shared-types'

import { Button } from '@/components/ui/button'

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'

import { ClientFormSelect } from '../forms/ClientFormControls'

import {
  serviceSchema,
  servicePackageSchema,
  clientServiceSchema,
  subscriptionSchema,
} from '../../schemas/service-management.schema'

import type {
  ServiceRequest,
  ServicePackageRequest,
  ClientServiceRequest,
  SubscriptionRequest,
} from '../../schemas/service-management.schema'

import {
  serviceDefaults,
  packageDefaults,
  assignmentDefaults,
  subscriptionDefaults,
} from './service-form.utils'

import {
  ServiceField,
  ServiceText,
  ServiceSelect,
  ServiceTextarea,
  ServiceToggle,
  ServicePriceFields,
} from './ServiceFormControls'

export type ServiceFormTarget =
  | { kind: 'catalogue'; record?: Service }
  | { kind: 'package'; record?: ServicePackage }
  | { kind: 'assignment'; record?: ClientService }
  | { kind: 'subscription'; record?: ClientSubscription }

export type ServiceFormValue =
  | { kind: 'catalogue'; request: ServiceRequest }
  | { kind: 'package'; request: ServicePackageRequest }
  | { kind: 'assignment'; request: ClientServiceRequest }
  | { kind: 'subscription'; request: SubscriptionRequest }

const titles = {
  catalogue: 'service',
  package: 'service package',
  assignment: 'assigned service',
  subscription: 'subscription',
}

export function ServiceManagementDialog({
  target,
  catalogue,
  packages,
  onClose,
  onSave,
}: {
  target: ServiceFormTarget
  catalogue: Service[]
  packages: ServicePackage[]
  onClose: () => void
  onSave: (value: ServiceFormValue) => Promise<void>
}) {
  const [service, setService] = useState(() =>
    serviceDefaults(
      target.kind === 'catalogue' ? target.record : undefined
    )
  )

  const [servicePackage, setPackage] = useState(() =>
    packageDefaults(
      target.kind === 'package' ? target.record : undefined
    )
  )

  const [assignment, setAssignment] = useState(() =>
    assignmentDefaults(
      undefined,
      target.kind === 'assignment' ? target.record : undefined
    )
  )

  const [subscription, setSubscription] = useState(() =>
    subscriptionDefaults(
      undefined,
      target.kind === 'subscription' ? target.record : undefined
    )
  )

  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const activeServices = catalogue.filter(item =>
    item.isActive && !item.archivedAt
  )

  const activePackages = packages.filter(item =>
    item.isActive &&
    !item.archivedAt &&
    item.billingCycle !== 'one_time'
  )

  async function submit(event: FormEvent) {
    event.preventDefault()

    if (pending) return

    setPending(true)
    setError(null)

    try {
      switch (target.kind) {
        case 'catalogue':
          await onSave({
            kind: 'catalogue',
            request: serviceSchema.parse(service),
          })
          break

        case 'package':
          await onSave({
            kind: 'package',
            request: servicePackageSchema.parse(servicePackage),
          })
          break

        case 'assignment':
          await onSave({
            kind: 'assignment',
            request: clientServiceSchema.parse(assignment),
          })
          break

        case 'subscription':
          await onSave({
            kind: 'subscription',
            request: subscriptionSchema.parse(subscription),
          })
          break
      }

      onClose()
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to save record.'
      )
    } finally {
      setPending(false)
    }
  }

  return (
    <Dialog
      open
      onOpenChange={open => {
        if (!open && !pending) onClose()
      }}
    >
      <DialogContent
        showCloseButton={!pending}
        className="gap-3 sm:max-w-[640px]"
      >
        <DialogHeader>
          <DialogTitle>
            {target.record ? 'Edit' : 'Add'} {titles[target.kind]}
          </DialogTitle>
          <DialogDescription>
            Configure pricing, billing and service information.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4">
          <fieldset disabled={pending} className="space-y-3">

            {target.kind === 'catalogue' && (
              <>
                <ServiceText
                  label="Service name"
                  value={service.name}
                  onChange={name => setService({ ...service, name })}
                />

                <ServiceSelect
                  label="Category"
                  value={service.category}
                  options={SERVICE_CATEGORIES}
                  onChange={category =>
                    setService({ ...service, category })
                  }
                />

                <ServicePriceFields
                  value={service.defaultPrice ?? {
                    amount: '0',
                    currencyCode: 'MVR',
                  }}
                  onChange={defaultPrice =>
                    setService({ ...service, defaultPrice })
                  }
                />

                <ServiceSelect
                  label="Default billing cycle"
                  value={service.defaultBillingCycle}
                  options={BILLING_CYCLES}
                  onChange={defaultBillingCycle =>
                    setService({ ...service, defaultBillingCycle })
                  }
                />

                <ServiceTextarea
                  label="Description"
                  value={service.description}
                  onChange={description =>
                    setService({ ...service, description })
                  }
                />

                <ServiceToggle
                  label="Active service"
                  checked={service.isActive}
                  onChange={isActive =>
                    setService({ ...service, isActive })
                  }
                />
              </>
            )}

            {target.kind === 'package' && (
              <>
                <ServiceText
                  label="Package name"
                  value={servicePackage.name}
                  onChange={name =>
                    setPackage({ ...servicePackage, name })
                  }
                />

                <ServicePriceFields
                  value={servicePackage.price}
                  onChange={price =>
                    setPackage({ ...servicePackage, price })
                  }
                />

                <ServiceSelect
                  label="Billing cycle"
                  value={servicePackage.billingCycle}
                  options={BILLING_CYCLES}
                  onChange={billingCycle =>
                    setPackage({ ...servicePackage, billingCycle })
                  }
                />

                <div className="space-y-2 rounded-md border p-3">
                  <div className="text-xs font-medium">
                    Included services
                  </div>

                  {catalogue.filter(item =>
                    activeServices.some(active => active.id === item.id) ||
                    servicePackage.items.some(row => row.serviceId === item.id)
                  ).map(item => {
                    const selected = servicePackage.items.find(
                      row => row.serviceId === item.id
                    )

                    return (
                      <div
                        key={item.id}
                        className="flex items-center gap-3"
                      >
                        <ServiceToggle
                          label={item.name}
                          checked={Boolean(selected)}
                          onChange={checked => setPackage({
                            ...servicePackage,
                            items: checked
                              ? [...servicePackage.items, {
                                  serviceId: item.id,
                                  quantity: 1,
                                  deliverables: structuredClone(
                                    item.deliverables
                                  ),
                                }]
                              : servicePackage.items.filter(
                                  row => row.serviceId !== item.id
                                ),
                          })}
                        />

                        {selected && (
                          <input
                            aria-label={`${item.name} quantity`}
                            type="number"
                            min={1}
                            max={1000}
                            value={selected.quantity}
                            className="ml-auto h-7 w-16 rounded border bg-background px-2 text-xs"
                            onChange={event => setPackage({
                              ...servicePackage,
                              items: servicePackage.items.map(row =>
                                row.serviceId === item.id
                                  ? {
                                      ...row,
                                      quantity: Number(event.target.value),
                                    }
                                  : row
                              ),
                            })}
                          />
                        )}
                      </div>
                    )
                  })}
                </div>

                <ServiceTextarea
                  label="Description"
                  value={servicePackage.description}
                  onChange={description =>
                    setPackage({ ...servicePackage, description })
                  }
                />

                <ServiceToggle
                  label="Active package"
                  checked={servicePackage.isActive}
                  onChange={isActive =>
                    setPackage({ ...servicePackage, isActive })
                  }
                />
              </>
            )}

            {target.kind === 'assignment' && (
              <>
                <ServiceField label="Catalogue service">
                  <ClientFormSelect
                    disabled={Boolean(target.record)}
                    value={assignment.serviceId}
                    onChange={event => setAssignment(
                      assignmentDefaults(
                        catalogue.find(
                          item => item.id === event.target.value
                        )
                      )
                    )}
                  >
                    <option value="">Select service</option>
                    {catalogue.filter(item =>
                      activeServices.some(active => active.id === item.id) ||
                      item.id === assignment.serviceId
                    ).map(item => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </ClientFormSelect>
                </ServiceField>

                <ServiceText
                  label="Service name"
                  value={assignment.name}
                  onChange={name =>
                    setAssignment({ ...assignment, name })
                  }
                />

                <ServicePriceFields
                  value={assignment.price}
                  onChange={price =>
                    setAssignment({ ...assignment, price })
                  }
                />

                <div className="grid grid-cols-2 gap-3">
                  <ServiceSelect
                    label="Status"
                    value={assignment.status}
                    options={CLIENT_SERVICE_STATUSES}
                    onChange={status =>
                      setAssignment({ ...assignment, status })
                    }
                  />

                  <ServiceSelect
                    label="Billing cycle"
                    value={assignment.billingCycle}
                    options={BILLING_CYCLES}
                    onChange={billingCycle => setAssignment({
                      ...assignment,
                      billingCycle,
                      autoRenew: billingCycle === 'one_time'
                        ? false
                        : assignment.autoRenew,
                    })}
                  />

                  <ServiceText
                    label="Start date"
                    type="date"
                    value={assignment.startDate}
                    onChange={value => setAssignment({
                      ...assignment,
                      startDate: value || null,
                    })}
                  />

                  <ServiceText
                    label="End date"
                    type="date"
                    value={assignment.endDate}
                    onChange={value => setAssignment({
                      ...assignment,
                      endDate: value || null,
                    })}
                  />
                </div>

                {assignment.billingCycle !== 'one_time' && (
                  <ServiceToggle
                    label="Automatically renew"
                    checked={assignment.autoRenew}
                    onChange={autoRenew =>
                      setAssignment({ ...assignment, autoRenew })
                    }
                  />
                )}

                <ServiceTextarea
                  label="Notes"
                  value={assignment.notes}
                  onChange={notes =>
                    setAssignment({ ...assignment, notes })
                  }
                />
              </>
            )}

            {target.kind === 'subscription' && (
              <>
                <ServiceField label="Service package">
                  <ClientFormSelect
                    disabled={Boolean(target.record)}
                    value={subscription.packageId}
                    onChange={event => setSubscription(
                      subscriptionDefaults(
                        packages.find(
                          item => item.id === event.target.value
                        )
                      )
                    )}
                  >
                    <option value="">Select package</option>
                    {packages.filter(item =>
                      activePackages.some(active => active.id === item.id) ||
                      item.id === subscription.packageId
                    ).map(item => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </ClientFormSelect>
                </ServiceField>

                <ServiceText
                  label="Subscription name"
                  value={subscription.name}
                  onChange={name =>
                    setSubscription({ ...subscription, name })
                  }
                />

                <ServicePriceFields
                  value={subscription.price}
                  onChange={price =>
                    setSubscription({ ...subscription, price })
                  }
                />

                <div className="grid grid-cols-2 gap-3">
                  <ServiceSelect
                    label="Status"
                    value={subscription.status}
                    options={CLIENT_SERVICE_STATUSES}
                    onChange={status =>
                      setSubscription({ ...subscription, status })
                    }
                  />

                  <ServiceSelect
                    label="Billing cycle"
                    value={subscription.billingCycle}
                    options={[
                      'weekly',
                      'monthly',
                      'quarterly',
                      'semi_annually',
                      'annually',
                    ] as const}
                    onChange={billingCycle =>
                      setSubscription({ ...subscription, billingCycle })
                    }
                  />

                  {([
                    ['startDate', 'Start date'],
                    ['endDate', 'End date'],
                    ['currentPeriodStart', 'Current period start'],
                    ['currentPeriodEnd', 'Current period end'],
                    ['nextBillingDate', 'Next billing date'],
                  ] as const).map(([field, label]) => (
                    <ServiceText
                      key={field}
                      label={label}
                      type="date"
                      value={subscription[field]}
                      onChange={value => setSubscription({
                        ...subscription,
                        [field]: value || null,
                      })}
                    />
                  ))}
                </div>

                <ServiceToggle
                  label="Automatically renew"
                  checked={subscription.autoRenew}
                  onChange={autoRenew =>
                    setSubscription({ ...subscription, autoRenew })
                  }
                />

                <ServiceTextarea
                  label="Notes"
                  value={subscription.notes}
                  onChange={notes =>
                    setSubscription({ ...subscription, notes })
                  }
                />
              </>
            )}
          </fieldset>

          {error && (
            <div
              role="alert"
              className="max-h-32 overflow-auto rounded border border-danger/20 p-3 text-xs text-danger"
            >
              {error}
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={onClose}
            >
              Cancel
            </Button>

            <Button type="submit" disabled={pending}>
              {pending ? 'Saving...' : 'Save changes'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
