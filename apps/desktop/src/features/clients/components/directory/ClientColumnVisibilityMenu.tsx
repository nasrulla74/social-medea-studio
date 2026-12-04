import { useId } from 'react'

import {
  Columns3,
  Lock,
  RotateCcw,
} from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Separator } from '@/components/ui/separator'

import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from '@/components/ui/popover'

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'

import {
  CLIENT_COLUMN_CONFIG,
  type ClientColumnId,
} from '../../constants/client-columns.config'

import {
  isClientColumnVisible,
  type ClientColumnVisibility,
} from '../../utils/client-column-visibility.utils'

interface ClientColumnVisibilityMenuProps {
  visibility: ClientColumnVisibility

  onVisibilityChange: (
    columnId: ClientColumnId,
    visible: boolean
  ) => void

  onReset: () => void
  disabled?: boolean
}

const menuColumns = CLIENT_COLUMN_CONFIG.filter(
  (column) => column.id !== 'selection'
)

export function ClientColumnVisibilityMenu({
  visibility,
  onVisibilityChange,
  onReset,
  disabled = false,
}: ClientColumnVisibilityMenuProps) {
  const id = useId()

  const visibleCount = menuColumns.filter(
    (column) =>
      !column.canHide ||
      isClientColumnVisible(visibility, column.id)
  ).length

  const hiddenCount =
    menuColumns.length - visibleCount

  return (
    <Popover>
      <Tooltip>
        <TooltipTrigger
          render={
            <PopoverTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={disabled}
                  aria-label="Manage columns"
                  className="relative size-8 shrink-0 rounded-md"
                />
              }
            />
          }
        >
          <Columns3
            className="size-4"
            strokeWidth={1.8}
            aria-hidden="true"
          />

          {hiddenCount > 0 && (
            <span
              className="absolute right-1 top-1 size-1.5 rounded-full bg-foreground"
              aria-hidden="true"
            />
          )}
        </TooltipTrigger>

        <TooltipContent side="bottom">
          Manage columns
        </TooltipContent>
      </Tooltip>

      <PopoverContent
        align="end"
        sideOffset={6}
        className="w-56 gap-2 rounded-md border border-border bg-card p-3 text-card-foreground shadow-md"
      >
        <PopoverHeader>
          <PopoverTitle className="text-[13px] font-semibold">
            Manage columns
          </PopoverTitle>

          <PopoverDescription className="text-[11px]">
            {visibleCount} of {menuColumns.length} columns visible
          </PopoverDescription>
        </PopoverHeader>

        <Separator />

        <div
          role="group"
          aria-label="Column visibility"
          className="flex flex-col gap-0.5"
        >
          {menuColumns.map((column) => {
            const checkboxId =
              `${id}-${column.id}`

            const visible =
              !column.canHide ||
              isClientColumnVisible(
                visibility,
                column.id
              )

            return (
              <div
                key={column.id}
                className="flex min-h-8 items-center gap-2 rounded-sm px-1.5 hover:bg-muted/50"
              >
                <Checkbox
                  id={checkboxId}
                  checked={visible}
                  disabled={!column.canHide}
                  onCheckedChange={(checked) => {
                    if (column.canHide) {
                      onVisibilityChange(
                        column.id,
                        checked
                      )
                    }
                  }}
                />

                <label
                  htmlFor={checkboxId}
                  className="min-w-0 flex-1 cursor-pointer text-xs"
                >
                  {column.label}
                </label>

                {!column.canHide && (
                  <Lock
                    className="size-3 text-muted-foreground"
                    aria-label="Required column"
                  />
                )}
              </div>
            )
          })}
        </div>

        <Separator />

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={hiddenCount === 0}
          onClick={onReset}
          className="h-8 w-full justify-center gap-2 text-xs"
        >
          <RotateCcw
            className="size-3.5"
            aria-hidden="true"
          />

          Reset columns
        </Button>
      </PopoverContent>
    </Popover>
  )
}
