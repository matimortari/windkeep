<template>
  <nav class="navigation-group relative w-full justify-end md:w-auto" aria-label="Audit Filters">
    <AuditDatePicker v-model="dateFilter" @update:model-value="updateFilter('date', $event, false)" @apply="applyDateFilter" />

    <div ref="actionDropdownRef" class="md:relative">
      <button type="button" class="btn" @click="isActionDropdownOpen = !isActionDropdownOpen">
        <span>{{ auditActions?.find((a: { value: string; label: string }) => a.value === currentAuditFilters.action)?.label || 'All Actions' }}</span>
        <icon name="ph:caret-down-bold" size="15" />
      </button>

      <transition name="dropdown">
        <ul v-if="isActionDropdownOpen" class="dropdown-menu" role="menu">
          <li>
            <button type="button" class="w-full rounded-lg p-2 text-left hover:bg-muted/60" :class="!currentAuditFilters.action ? 'bg-muted' : ''" @click="updateFilter('action', '')">
              All Actions
            </button>
          </li>
          <li v-for="action in auditActions" :key="action.value">
            <button type="button" class="w-full rounded-lg p-2 text-left hover:bg-muted/60" :class="action.value === currentAuditFilters.action ? 'bg-muted' : ''" @click="updateFilter('action', action.value)">
              {{ action.label }}
            </button>
          </li>
        </ul>
      </transition>
    </div>

    <div ref="userDropdownRef" class="md:relative">
      <button type="button" class="btn" @click="isUserDropdownOpen = !isUserDropdownOpen">
        <img v-if="selectedFilterUser?.image" :src="selectedFilterUser.image" alt="Avatar" class="size-5 rounded-full border">
        <span>{{ selectedFilterUser?.name || "All Users" }}</span>
        <icon name="ph:caret-down-bold" size="15" />
      </button>

      <transition name="dropdown">
        <ul v-if="isUserDropdownOpen" class="dropdown-menu" role="menu">
          <li>
            <button type="button" class="navigation-group w-full rounded-lg p-2 text-left hover:bg-muted/60" :class="!currentAuditFilters.userId ? 'bg-muted' : ''" @click="updateFilter('user', '')">
              All Users
            </button>
          </li>
          <li v-for="user in availableUsers" :key="user.id">
            <button type="button" class="navigation-group w-full rounded-lg p-2 text-left hover:bg-muted/60" :class="user.id === currentAuditFilters.userId ? 'bg-muted' : ''" @click="updateFilter('user', user.id)">
              <img v-if="user.image" :src="user.image" alt="Avatar" class="size-5 rounded-full border">
              <span class="truncate">{{ user.name }}</span>
            </button>
          </li>
        </ul>
      </transition>
    </div>
  </nav>
</template>

<script setup lang="ts">
const orgStore = useOrgStore()
const { activeOrg, auditActions, auditFilters, currentAuditFilters } = storeToRefs(useOrgStore())
const dateFilter = ref<{ start?: string, end?: string }>({})
const isUserDropdownOpen = ref(false)
const isActionDropdownOpen = ref(false)
const userDropdownRef = ref<HTMLElement | null>(null)
const actionDropdownRef = ref<HTMLElement | null>(null)
useClickOutside(userDropdownRef, () => isUserDropdownOpen.value = false, { escapeKey: true })
useClickOutside(actionDropdownRef, () => isActionDropdownOpen.value = false, { escapeKey: true })
const availableUsers = computed(() => auditFilters.value?.users || [])
const selectedFilterUser = computed(() => availableUsers.value.find((u: AuditFilters["users"][number]) => u.id === currentAuditFilters.value.userId))

function toDateInput(value?: string | Date): string | undefined {
  if (!value) {
    return undefined
  }

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return undefined
  }

  const y = date.getUTCFullYear()
  const m = String(date.getUTCMonth() + 1).padStart(2, "0")
  const d = String(date.getUTCDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

function updateFilter(type: "date" | "user" | "action", value: any, shouldFetch = true) {
  const updated = { ...currentAuditFilters.value, page: 1 }

  if (type === "date") {
    updated.startDate = value?.start ? `${value.start}T00:00:00.000Z` : undefined
    updated.endDate = value?.end ? `${value.end}T23:59:59.999Z` : undefined
  }
  else if (type === "user") {
    updated.userId = value || undefined
    isUserDropdownOpen.value = false
  }
  else if (type === "action") {
    updated.action = value || undefined
    isActionDropdownOpen.value = false
  }
  orgStore.updateFilters(updated)
  if (!shouldFetch) {
    return
  }

  orgStore.getAuditLogs(activeOrg.value!.id, updated)
}

function applyDateFilter() {
  if (!activeOrg.value?.id) {
    return
  }

  const updated = { ...currentAuditFilters.value, page: 1 }
  orgStore.updateFilters(updated)
  orgStore.getAuditLogs(activeOrg.value.id, updated)
}

// Sync date filter inputs with current filters
watch(() => [currentAuditFilters.value.startDate, currentAuditFilters.value.endDate], ([startDate, endDate]) => {
  dateFilter.value = { start: toDateInput(startDate), end: toDateInput(endDate) }
}, { immediate: true })
</script>
