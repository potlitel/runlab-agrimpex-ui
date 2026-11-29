import React from 'react'
import { useNavigate } from '@tanstack/react-router'
import { ArrowRight, ChevronRight, Laptop, Moon, Sun } from 'lucide-react'
import { useSearch } from '@/context/search-provider'
import { useTheme } from '@/context/theme-provider'
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command'
import { sidebarData } from './layout/data/sidebar-data'
import { ScrollArea } from './ui/scroll-area'

function highlightText(text: string, query: string): React.ReactNode {
  const normalizedQuery = query.trim().toLowerCase()
  if (!normalizedQuery) return text

  const lowerText = text.toLowerCase()
  const parts: React.ReactNode[] = []
  let cursor = 0
  let key = 0
  let matchIndex = lowerText.indexOf(normalizedQuery)

  while (matchIndex !== -1) {
    if (matchIndex > cursor) {
      parts.push(text.slice(cursor, matchIndex))
    }
    parts.push(
      <mark
        key={`command-highlight-${key}`}
        className='bg-transparent font-semibold text-foreground'
      >
        {text.slice(matchIndex, matchIndex + normalizedQuery.length)}
      </mark>,
    )
    cursor = matchIndex + normalizedQuery.length
    matchIndex = lowerText.indexOf(normalizedQuery, cursor)
    key += 1
  }

  if (cursor < text.length) {
    parts.push(text.slice(cursor))
  }

  return parts
}

export function CommandMenu() {
  const navigate = useNavigate()
  const { setTheme } = useTheme()
  const { open, setOpen } = useSearch()
  const [query, setQuery] = React.useState('')

  const runCommand = React.useCallback(
    (command: () => unknown) => {
      setOpen(false)
      command()
    },
    [setOpen],
  )

  const renderHighlighted = (text: string) => highlightText(text, query)

  return (
    <CommandDialog
      modal
      open={open}
      onOpenChange={setOpen}
      overlayClassName='bg-background/80 backdrop-blur-md'
    >
      <CommandInput
        value={query}
        onValueChange={setQuery}
        placeholder='Buscar acciones, tests o documentación...'
      />
      <CommandList>
        <ScrollArea type='hover' className='h-72 pe-1'>
          <CommandEmpty>No results found.</CommandEmpty>
          {sidebarData.navGroups.map((group) => (
            <CommandGroup
              key={group.title}
              heading={group.title}
              className='overflow-visible [&_[cmdk-group-heading]]:sticky [&_[cmdk-group-heading]]:top-0 [&_[cmdk-group-heading]]:z-10 [&_[cmdk-group-heading]]:bg-popover'
            >
              {group.items.map((navItem, i) => {
                if (navItem.url)
                  return (
                    <CommandItem
                      key={`${navItem.url}-${i}`}
                      value={navItem.title}
                      onSelect={() => {
                        runCommand(() => navigate({ to: navItem.url }))
                      }}
                    >
                      <div className='flex size-4 items-center justify-center'>
                        {navItem.icon ? (
                          <navItem.icon className='size-4 text-muted-foreground' />
                        ) : (
                          <ArrowRight className='size-2 text-muted-foreground/80' />
                        )}
                      </div>
                      <span className='truncate'>{renderHighlighted(navItem.title)}</span>
                      <ChevronRight className='ms-auto size-4 text-muted-foreground' />
                    </CommandItem>
                  )

                return navItem.items?.map((subItem, i) => {
                  const SubIcon = subItem.icon ?? ArrowRight
                  return (
                    <CommandItem
                      key={`${navItem.title}-${subItem.url}-${i}`}
                      value={`${navItem.title}-${subItem.title}`}
                      onSelect={() => {
                        runCommand(() => navigate({ to: subItem.url }))
                      }}
                    >
                      <div className='flex size-4 items-center justify-center'>
                        <SubIcon className='size-4 text-muted-foreground' />
                      </div>
                      <span>{renderHighlighted(navItem.title)}</span>
                      <ChevronRight className='size-4 text-muted-foreground' />
                      <span>{renderHighlighted(subItem.title)}</span>
                    </CommandItem>
                  )
                })
              })}
            </CommandGroup>
          ))}
          <CommandSeparator />
          <CommandGroup
            heading='Theme'
            className='overflow-visible [&_[cmdk-group-heading]]:sticky [&_[cmdk-group-heading]]:top-0 [&_[cmdk-group-heading]]:z-10 [&_[cmdk-group-heading]]:bg-popover'
          >
            <CommandItem value='light' onSelect={() => runCommand(() => setTheme('light'))}>
              <Sun /> <span>{renderHighlighted('Light')}</span>
            </CommandItem>
            <CommandItem value='dark' onSelect={() => runCommand(() => setTheme('dark'))}>
              <Moon className='scale-90' /> <span>{renderHighlighted('Dark')}</span>
            </CommandItem>
            <CommandItem value='system' onSelect={() => runCommand(() => setTheme('system'))}>
              <Laptop /> <span>{renderHighlighted('System')}</span>
            </CommandItem>
          </CommandGroup>
        </ScrollArea>
      </CommandList>
      <div className='flex items-center justify-center border-t px-3 py-2'>
        <div className='flex items-center gap-4 text-xs text-muted-foreground'>
          <span className='flex items-center gap-1.5'>
            <kbd className='pointer-events-none inline-flex h-5 items-center justify-center rounded border bg-muted px-1.5 font-mono text-[10px] font-medium'>
              ↑↓
            </kbd>
            <span>Navegar</span>
          </span>
          <span className='flex items-center gap-1.5'>
            <kbd className='pointer-events-none inline-flex h-5 items-center justify-center rounded border bg-muted px-1.5 font-mono text-[10px] font-medium'>
              ↵
            </kbd>
            <span>Seleccionar</span>
          </span>
          <span className='flex items-center gap-1.5'>
            <kbd className='pointer-events-none inline-flex h-5 items-center justify-center rounded border bg-muted px-1.5 font-mono text-[10px] font-medium'>
              Esc
            </kbd>
            <span>Cerrar</span>
          </span>
        </div>
      </div>
    </CommandDialog>
  )
}
