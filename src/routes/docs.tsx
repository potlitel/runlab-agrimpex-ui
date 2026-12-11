import { createFileRoute } from '@tanstack/react-router'
import { AuthenticatedLayout } from '@/components/layout/authenticated-layout'
import { DocsPage } from '@/features/docs'

export const Route = createFileRoute('/docs')({
  component: () => (
    <AuthenticatedLayout>
      <DocsPage />
    </AuthenticatedLayout>
  ),
})
