<template>
  <TabSection title="Access Control">
    <template #context>
      <h3 class="flex max-w-full min-w-0 items-center gap-1 text-muted-foreground">
        <span class="min-w-0 truncate">{{ project?.name }}</span>
        <nuxt-link
          v-if="project?.website" :href="project.website"
          target="_blank" class="shrink-0"
          aria-label="Visit project website"
        >
          <icon name="ph:arrow-up-right-bold" size="15" class="hover:text-primary" />
        </nuxt-link>
      </h3>
    </template>

    <template #actions>
      <nav class="navigation-group w-full justify-end md:w-auto">
        <template v-if="canManage">
          <button type="button" class="btn" @click="isTokenDialogOpen = true">
            <icon name="ph:key-bold" size="20" />
            <span>Create Token</span>
          </button>
          <button type="button" class="btn-primary" :disabled="!availableOrgMembers.length" @click="isAddDialogOpen = true">
            <icon name="ph:plus-circle-bold" size="20" />
            <span>Add Member</span>
          </button>
          <button type="button" class="btn-ghost" @click="isIntegrationsSheetOpen = true">
            <icon name="ph:plugs-connected-bold" size="20" />
            <span class="hidden md:inline">Integrations</span>
          </button>
        </template>
      </nav>
    </template>

    <div class="flex flex-col gap-2 py-4">
      <section class="flex flex-col gap-2">
        <header class="flex flex-col gap-1">
          <h6>
            Members
          </h6>
          <p class="text-caption">
            Users with access to this project, their roles, and environments.
          </p>
        </header>

        <Empty v-if="!sortedMembers.length" message="No members found." icon-name="ph:users-three-bold" />

        <div v-else class="table-wrapper">
          <table>
            <thead>
              <tr>
                <th v-for="col in memberColumns" :key="col.key" :class="col.class">
                  <div class="navigation-group">
                    <span>{{ col.label }}</span>
                    <button
                      v-if="col.sortable" type="button"
                      class="flex items-center hover:text-secondary" :aria-label="`Sort by ${col.label}`"
                      @click="toggleMemberSort(col.key)"
                    >
                      <icon :name="getMemberSortIconName(col.key)" size="15" class="transition-transform" />
                    </button>
                  </div>
                </th>
              </tr>
            </thead>

            <tbody>
              <tr
                v-for="member in sortedMembers" :key="member.userId"
                class="hover:bg-muted/20" :class="canManageMember(member) ? 'cursor-pointer' : ''"
                @click="canManageMember(member) && openMemberDialog(member)"
              >
                <td>
                  <div class="navigation-group">
                    <img :src="member.user.image" alt="Avatar" class="hidden size-8 rounded-full border md:block">
                    <span class="truncate">{{ member.user?.name }}</span>
                  </div>
                </td>
                <td class="max-w-xs truncate">
                  {{ member.user?.email }}
                </td>
                <td class="w-28">
                  {{ ROLES.find(role => role.value === member.role)?.label }}
                </td>
                <td>
                  <div v-if="member.environment?.length" class="flex flex-nowrap items-center gap-1">
                    <span v-for="env in member.environment" :key="env" class="rounded-full border border-muted/40 bg-muted/20 px-1.5 py-0.5 text-xs font-medium whitespace-nowrap text-muted-foreground">{{ ENVIRONMENTS.find(e => e.value === env)?.label }}</span>
                  </div>
                </td>
                <td class="w-24 text-end">
                  <button v-if="canManageMember(member)" type="button" aria-label="Manage member" @click.stop="openMemberDialog(member)">
                    <icon name="ph:gear-bold" size="20" class="text-muted-foreground hover:text-secondary" />
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="flex flex-col gap-2 border-t py-4">
        <header class="flex flex-col gap-1">
          <h6>
            Service Tokens
          </h6>
          <p class="text-caption">
            Tokens for CI/CD pipelines and external tools to read secrets from selected environments.
          </p>
        </header>

        <Empty v-if="!sortedTokens.length" message="No service tokens for this project." icon-name="ph:key-bold" />

        <div v-else class="table-wrapper">
          <table>
            <thead>
              <tr>
                <th v-for="col in tokenColumns" :key="col.key" :class="col.class">
                  <div class="navigation-group">
                    <span>{{ col.label }}</span>
                    <button
                      v-if="col.sortable" type="button"
                      class="flex items-center hover:text-secondary" :aria-label="`Sort by ${col.label}`"
                      @click="toggleTokenSort(col.key)"
                    >
                      <icon :name="getTokenSortIconName(col.key)" size="15" class="transition-transform" />
                    </button>
                  </div>
                </th>
              </tr>
            </thead>

            <tbody>
              <tr v-for="token in sortedTokens" :key="token.id" class="hover:bg-muted/20">
                <td>
                  <div class="navigation-group">
                    <span class="truncate">{{ token.name }}</span>
                    <div v-if="token.environment?.length" class="flex flex-nowrap items-center gap-1">
                      <span v-for="env in token.environment" :key="env" class="rounded-full border border-muted/40 bg-muted/20 px-1.5 py-0.5 text-xs font-medium whitespace-nowrap text-muted-foreground">
                        {{ ENVIRONMENTS.find(e => e.value === env)?.label }}
                      </span>
                    </div>
                  </div>
                </td>
                <td class="w-40 whitespace-nowrap">
                  {{ token.expiresAt ? formatDate(token.expiresAt) : "Never" }}
                </td>
                <td class="w-40 whitespace-nowrap">
                  {{ token.lastUsedAt ? formatDate(token.lastUsedAt) : "Never" }}
                </td>
                <td class="max-w-xs truncate">
                  {{ token.user?.name }}
                </td>
                <td class="w-24 text-end">
                  <button type="button" aria-label="Revoke token" @click="handleRevokeToken(token.id)">
                    <icon name="ph:x-bold" size="20" class="text-muted-foreground hover:text-danger" />
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>

    <ProjectMemberAddDialog v-model:is-open="isAddDialogOpen" :project-id="project?.id ?? ''" :available-members="availableOrgMembers" @added="projectStore.getProjects()" />

    <ProjectMemberManageDialog
      v-model:is-open="isMemberDialogOpen" :project-id="project?.id ?? ''"
      :member="selectedMember" :can-remove="isOwner(project?.id ?? '')"
      @updated="projectStore.getProjects(); refreshTokens()"
    />

    <ProjectServiceTokenDialog v-model:is-open="isTokenDialogOpen" :project-id="project?.id ?? ''" @created="refreshTokens" />

    <ProjectIntegrationsSheet
      v-model:is-open="isIntegrationsSheetOpen" :project-id="project?.id ?? ''"
      :project-slug="project?.slug ?? ''" :can-manage="canManage"
      @token-created="refreshTokens"
    />
  </TabSection>
</template>

<script setup lang="ts">
const route = useRoute()
const slug = route.params.project
const isAddDialogOpen = ref(false)
const { user } = storeToRefs(useUserStore())
const { orgMembers } = storeToRefs(useOrgStore())
const projectStore = useProjectStore()
const { projects, serviceTokens, isOwner, isAdmin } = storeToRefs(projectStore)
const { confirm } = useUI()
const isMemberDialogOpen = ref(false)
const isTokenDialogOpen = ref(false)
const isIntegrationsSheetOpen = ref(false)
const selectedMember = ref<ProjectMembership | null>(null)
const project = computed(() => projects.value.find(p => p.slug === slug))
const memberships = computed(() => project.value?.memberships ?? [])
const canManage = computed(() => isOwner.value(project.value?.id ?? "") || isAdmin.value(project.value?.id ?? ""))

const memberColumns = [
  { key: "user.name", label: "Member", class: "", sortable: true },
  { key: "user.email", label: "Email", class: "", sortable: true },
  { key: "role", label: "Role", class: "w-28", sortable: true },
  { key: "environment", label: "Environments", class: "", sortable: false },
  { key: "actions", label: "Actions", class: "w-24 text-end", sortable: false },
]

const tokenColumns = [
  { key: "name", label: "Name", class: "", sortable: true },
  { key: "expiresAt", label: "Expires", class: "w-40", sortable: true },
  { key: "lastUsedAt", label: "Last used", class: "w-40", sortable: true },
  { key: "user.name", label: "Created by", class: "", sortable: true },
  { key: "actions", label: "Actions", class: "w-24 text-end", sortable: false },
]

const { sortedData: sortedMembers, toggleSort: toggleMemberSort, getSortIconName: getMemberSortIconName } = useTableSort(memberships)
const { sortedData: sortedTokens, toggleSort: toggleTokenSort, getSortIconName: getTokenSortIconName } = useTableSort(serviceTokens)

const availableOrgMembers = computed(() => {
  if (!project.value || !orgMembers.value) {
    return []
  }
  const memberIds = new Set(project.value.memberships?.map(m => m.userId) || [])
  return orgMembers.value.filter(member => !memberIds.has(member.user.id))
})

function canManageMember(member: ProjectMembership) {
  return canManage.value && member.userId !== user.value?.id && member.role !== "OWNER"
}

function openMemberDialog(member: ProjectMembership) {
  selectedMember.value = member
  isMemberDialogOpen.value = true
}

async function refreshTokens() {
  if (project.value?.id) {
    await projectStore.getProjectServiceTokens(project.value.id)
  }
}

async function handleRevokeToken(tokenId: string) {
  if (!await confirm({ title: "Revoke Service Token", message: "Are you sure you want to revoke this service token? Any system using it will lose access immediately.", confirmLabel: "Revoke", variant: "danger" })) {
    return
  }
  await projectStore.revokeProjectServiceToken(project.value?.id ?? "", tokenId)
}

// Fetch service tokens when project changes
watch(() => project.value?.id, async (id) => {
  if (!id) {
    return
  }
  await projectStore.getProjectServiceTokens(id)
}, { immediate: true })
</script>
