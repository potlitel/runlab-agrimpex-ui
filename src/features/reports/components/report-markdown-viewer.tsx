import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { MarkdownReportAttachment } from '@/types/contract'
import { Download } from 'lucide-react'
import { toast } from 'sonner'
import { useProfileStore } from '@/stores/profileStore'
import { reportsApi } from '@/lib/api'
import { MarkdownViewer } from '@/features/docs'
import { resolveMarkdownImagePath } from '@/features/docs/markdown-utils'
import {
  downloadReportMarkdown,
  fetchReportMarkdown,
  reportMarkdownUrl,
} from '../markdown-report'

export type ReportMarkdownViewerProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  reportId: string | null
  attachment?: MarkdownReportAttachment | null
  title?: string
}

export function ReportMarkdownViewer({
  open,
  onOpenChange,
  reportId,
  attachment,
  title,
}: ReportMarkdownViewerProps) {
  const activeProfileId = useProfileStore((s) => s.activeProfileId)
  const assetPath = attachment?.assetPath ?? attachment?.path ?? null
  const url = useMemo(
    () => reportMarkdownUrl(reportId, attachment),
    [reportId, attachment]
  )

  const contentQuery = useQuery({
    queryKey: [
      'reports',
      activeProfileId,
      'markdown',
      reportId,
      assetPath,
      attachment?.mtime,
      attachment,
    ],
    queryFn: () => fetchReportMarkdown(reportId, attachment),
    enabled: open && !!url,
    retry: false,
  })

  const error = contentQuery.error
    ? contentQuery.error instanceof Error
      ? contentQuery.error.message
      : 'No se pudo cargar el reporte Markdown'
    : null

  return (
    <MarkdownViewer
      open={open}
      onOpenChange={onOpenChange}
      content={contentQuery.data}
      name={attachment?.name}
      title={title || attachment?.name || 'Reporte Markdown'}
      relativePath={attachment?.assetPath ?? attachment?.path ?? undefined}
      size={attachment?.size}
      mtime={attachment?.mtime}
      source={attachment?.source ?? undefined}
      origin={attachment?.origin}
      resolveImageUrl={(src, { documentPath }) => {
        if (!reportId) return undefined
        const resolved = resolveMarkdownImagePath(src, documentPath)
        return resolved ? reportsApi.assetUrl(reportId, resolved) : undefined
      }}
      loading={contentQuery.isPending || contentQuery.isFetching}
      error={error}
      onRefresh={() => void contentQuery.refetch()}
      onRetry={() => void contentQuery.refetch()}
      downloadName={attachment?.name || attachment?.originalName}
      downloadFn={async () => {
        try {
          await downloadReportMarkdown(reportId, attachment)
          toast.success('Reporte Markdown descargado')
        } catch (e) {
          toast.error(
            e instanceof Error ? e.message : 'No se pudo descargar el reporte'
          )
        }
      }}
      actions={
        attachment ? (
          <span className='text-xs text-muted-foreground'>
            <Download className='inline size-3.5 align-[-2px]' />{' '}
            {attachment.name || 'reporte.md'}
          </span>
        ) : null
      }
      metadata={{
        'Origen del reporte': attachment?.sourcePattern || undefined,
        'Archivo original':
          attachment?.relativeSourcePath ||
          attachment?.originalName ||
          undefined,
      }}
    />
  )
}
