<template>
  <nav v-if="auditPagination && auditPagination.totalPages > 0" class="navigation-group w-full flex-1 justify-between" aria-label="auditPagination">
    <div class="navigation-group">
      <button
        type="button" class="btn"
        :disabled="!auditPagination.hasPrev" aria-label="First Page"
        @click="goToPage(1)"
      >
        <icon name="ph:arrow-line-left-bold" size="20" />
      </button>
      <button
        type="button" class="btn"
        :disabled="!auditPagination.hasPrev" aria-label="Previous Page"
        @click="goToPage(auditPagination.page - 1)"
      >
        <icon name="ph:arrow-left-bold" size="20" />
      </button>
    </div>

    <div class="text-caption flex flex-col items-center justify-center gap-1 whitespace-nowrap md:mx-4">
      <span>{{ auditPagination.page }} / {{ auditPagination.totalPages }}</span>
      <span v-if="auditPagination.totalItems" class="text-xs italic">{{ summary }}</span>
    </div>

    <div class="navigation-group">
      <button
        type="button" class="btn"
        :disabled="!auditPagination.hasNext" aria-label="Next Page"
        @click="goToPage(auditPagination.page + 1)"
      >
        <icon name="ph:arrow-right-bold" size="20" />
      </button>
      <button
        type="button" class="btn"
        :disabled="!auditPagination.hasNext" aria-label="Last Page"
        @click="goToPage(auditPagination.totalPages)"
      >
        <icon name="ph:arrow-line-right-bold" size="20" />
      </button>
    </div>
  </nav>
</template>

<script setup lang="ts">
const orgStore = useOrgStore()
const { activeOrg, auditPagination } = storeToRefs(orgStore)

const summary = computed(() => {
  const { page, limit, totalItems } = auditPagination.value!
  const start = (page - 1) * limit + 1
  const end = Math.min(page * limit, totalItems)
  const label = totalItems === 1 ? "log" : "logs"
  return `Showing ${start}–${end} of ${totalItems} ${label}`
})

function goToPage(page: number) {
  if (activeOrg.value) {
    orgStore.getAuditLogs(activeOrg.value.id, { ...orgStore.currentAuditFilters, page })
  }
}
</script>
