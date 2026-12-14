<template>
  <TabSection title="Secrets">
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
      <SecretsProjectActions
        :has-permission="hasPermission" :has-pending-changes="hasPendingChanges"
        :all-visible="allVisible" :available-tags="availableTags"
        :active-tag-filter="activeTagFilter" @open-secrets-dialog="dialog.open('secrets')"
        @open-editor-dialog="dialog.open('raw')" @export="exportToEnv"
        @save="saveAllChanges" @toggle-all-visible="allVisible = !allVisible"
        @discard="discardAllChanges" @filter-by-tag="activeTagFilter = $event"
        @search="searchQuery = $event"
      />
    </template>

    <Empty v-if="!displayedSecrets.length" message="Add a new secret or import from an .env file to get started." icon-name="ph:stack-minus-bold" />

    <div v-else class="flex max-h-screen flex-col gap-2">
      <SecretsTable
        :secrets="displayedSecrets" :project-id="project?.id ?? ''"
        :pending-changes="pendingChanges" :all-visible="allVisible"
        :active-tag-filter="activeTagFilter" @edit="handleEditSecret"
        @delete="handleDeleteSecret" @history="handleViewHistory"
        @filter-by-tag="activeTagFilter = $event"
      />
    </div>

    <button
      v-if="hasPermission" type="button"
      :class="{ 'border-secondary bg-secondary/5 text-secondary': isDragOver }"
      class="group mt-4 flex w-full flex-col items-center justify-center gap-4 rounded-lg border-2 border-dashed p-8 text-center text-muted-foreground transition-all hover:border-secondary hover:bg-muted/40 hover:text-secondary"
      aria-label="Drop a .env file to open the raw editor" @dragenter.prevent="onDragEnter"
      @dragover.prevent @dragleave.prevent="onDragLeave"
      @drop.prevent="onDrop" @click="envFileInput?.click()"
    >
      <icon :name="isDragOver ? 'ph:file-arrow-down-bold' : 'ph:upload-simple-bold'" size="50" class="transition-transform group-hover:scale-105" />
      <p class="text-caption">
        {{ isDragOver ? 'Drop to open in editor' : 'Drop a .env file here' }}
      </p>
      <p class="text-xs">
        Drag and drop a .env file here or click to upload manually.
      </p>
    </button>
    <input
      v-if="hasPermission" ref="envFileInput"
      type="file" accept=".env,.env.*,text/plain"
      class="hidden" aria-hidden="true"
      @change="onFileInputChange"
    >

    <SecretsCreateDialog :selected-secret="selectedSecret" :project-id="project?.id ?? ''" @close="dialog.close('secrets')" @save="handleSecretChange" />
    <SecretsEditorDialog
      v-model:initial-content="importedEnvContent" :project-id="project?.id ?? ''"
      :secrets="displayedSecrets" @close="dialog.close('raw')"
      @save="handleImportSecrets"
    />
    <SecretsHistoryDialog :secret-id="historySecretId" :secret-key="historySecretKey" :project-id="project?.id ?? ''" @close="() => { dialog.close('history'); historySecretId = ''; historySecretKey = '' }" />
  </TabSection>
</template>

<script setup lang="ts">
const props = defineProps<{
  project: Project | undefined
  hasPermission: boolean
}>()

const secretsStore = useSecretsStore()
const { dialog, confirm } = useUI()
const selectedSecret = computed(() => dialog.data("secrets"))
const { secrets } = storeToRefs(secretsStore)
const activeTagFilter = ref<string | null>(null)
const historySecretId = ref("")
const historySecretKey = ref("")
const searchQuery = ref("")
const allVisible = ref(false)
const pendingChanges = reactive<Map<string, PendingChange>>(new Map())
const hasPendingChanges = computed(() => pendingChanges.size > 0)
const importedEnvContent = ref<string | null>(null)
const isDragOver = ref(false)
const dragDepth = ref(0)
const envFileInput = ref<HTMLInputElement | null>(null)

function onDragEnter() {
  dragDepth.value += 1
  isDragOver.value = true
}

function onDragLeave() {
  dragDepth.value = Math.max(0, dragDepth.value - 1)
  if (dragDepth.value === 0) {
    isDragOver.value = false
  }
}

function openEditorWithEnvText(text: string) {
  importedEnvContent.value = text
  dialog.open("raw")
}

async function readEnvFile(file: File) {
  const text = await file.text()
  if (!text.trim()) {
    return
  }
  openEditorWithEnvText(text)
}

async function onDrop(event: DragEvent) {
  dragDepth.value = 0
  isDragOver.value = false
  const file = event.dataTransfer?.files?.[0]
  if (!file) {
    return
  }
  await readEnvFile(file)
}

async function onFileInputChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ""
  if (!file) {
    return
  }
  await readEnvFile(file)
}

const displayedSecrets = computed(() => {
  const secretsMap = new Map<string, Secret>()
  for (const secret of secrets.value) {
    secretsMap.set(secret.key, secret)
  }
  for (const [_key, change] of pendingChanges) {
    secretsMap.set(change.secret.key, change.secret)
  }

  let list = [...secretsMap.values()]
  if (activeTagFilter.value) {
    list = list.filter(secret => secret.tags?.includes(activeTagFilter.value!))
  }
  if (searchQuery.value.trim()) {
    const query = searchQuery.value.toLowerCase().trim()
    list = list.filter(secret => secret.key.toLowerCase().includes(query) || secret.description?.toLowerCase().includes(query) || secret.values?.some(v => v.value.toLowerCase().includes(query)))
  }

  return list
})

const availableTags = computed(() => {
  const tags = new Set<string>()
  secrets.value.forEach(secret => secret.tags?.forEach(tag => tags.add(tag)))
  pendingChanges.forEach(change => change.secret.tags?.forEach(tag => tags.add(tag)))
  return Array.from(tags).sort((a, b) => a.localeCompare(b))
})

function handleEditSecret(secret: Secret) {
  dialog.open("secrets", secret)
}

function handleViewHistory(secret: Secret) {
  historySecretId.value = secret.id
  historySecretKey.value = secret.key
  dialog.open("history")
}

function handleDeleteSecret(key: string) {
  if (!displayedSecrets.value.some(s => s.key === key)) {
    return
  }

  const existingChange = pendingChanges.get(key)
  if (existingChange?.type === "delete") {
    if (existingChange.originalSecret && hasSecretChanges(existingChange.secret, existingChange.originalSecret)) {
      pendingChanges.set(key, { type: "update", secret: existingChange.secret, originalSecret: existingChange.originalSecret })
    }
    else {
      pendingChanges.delete(key)
    }

    return
  }

  if (existingChange?.type === "create") {
    pendingChanges.delete(key)
  }
  else {
    const originalSecret = secrets.value.find(s => s.key === key)
    if (originalSecret) {
      pendingChanges.set(key, { type: "delete", secret: existingChange?.secret ?? originalSecret, originalSecret })
    }
  }
}

function hasSecretChanges(secret: Secret, originalSecret: Secret): boolean {
  const normalizeValues = (values: SecretValue[] | undefined) => Array.from(values ?? [], v => `${v.environment}:${v.value}`).sort()
  const normalizeTags = (tags: string[] | undefined) => [...(tags ?? [])].sort()
  return (secret.description ?? "") !== (originalSecret.description ?? "") || JSON.stringify(normalizeTags(secret.tags)) !== JSON.stringify(normalizeTags(originalSecret.tags)) || JSON.stringify(normalizeValues(secret.values)) !== JSON.stringify(normalizeValues(originalSecret.values))
}

function handleSecretChange(secret: Secret) {
  if (selectedSecret.value && selectedSecret.value.key !== secret.key) {
    const oldKey = selectedSecret.value.key
    if (pendingChanges.get(oldKey)?.type === "create") {
      pendingChanges.delete(oldKey)
    }
    else {
      const originalSecret = secrets.value.find(s => s.key === oldKey)
      if (originalSecret) {
        pendingChanges.set(oldKey, { type: "delete", secret: originalSecret, originalSecret })
      }
    }
    secret.id = ""
  }

  const existingSecret = secrets.value.find(s => s.key === secret.key)
  const existingChange = pendingChanges.get(secret.key)
  if (!existingSecret || existingChange?.type === "create") {
    pendingChanges.set(secret.key, { type: "create", secret })
  }
  else if (hasSecretChanges(secret, existingSecret)) {
    pendingChanges.set(secret.key, { type: "update", secret, originalSecret: existingSecret })
  }
  else {
    pendingChanges.delete(secret.key)
  }

  dialog.close("secrets")
}

function applyImportedSecret(importedSecret: Secret) {
  const existingSecret = secrets.value.find(s => s.key === importedSecret.key)
  const pendingChange = pendingChanges.get(importedSecret.key)

  if (!existingSecret && !pendingChange) {
    pendingChanges.set(importedSecret.key, { type: "create", secret: importedSecret as unknown as Secret })
    return
  }

  const baseSecret = pendingChange?.secret || existingSecret!
  const mergedSecret: Secret = { ...baseSecret, values: mergeSecretValues(baseSecret.values, importedSecret.values) }

  pendingChanges.set(importedSecret.key, existingSecret ? { type: "update", secret: mergedSecret, originalSecret: existingSecret } : { type: "create", secret: mergedSecret })
}

function applyRemovedKey(key: string, environment: Environment) {
  const existingSecret = secrets.value.find(s => s.key === key)
  if (!existingSecret) {
    return
  }

  const baseSecret = pendingChanges.get(key)?.secret || existingSecret
  const updatedValues = (baseSecret.values || []).filter(v => v.environment !== environment)

  pendingChanges.set(key, updatedValues.length === 0 ? { type: "delete", secret: existingSecret, originalSecret: existingSecret } : { type: "update", secret: { ...baseSecret, values: updatedValues }, originalSecret: existingSecret })
}

function handleImportSecrets(importedSecrets: Secret[], removedKeys: { key: string, environment: Environment }[]) {
  dialog.close("raw")
  importedSecrets.forEach(applyImportedSecret)
  removedKeys.forEach(({ key, environment }) => applyRemovedKey(key, environment))
}

async function saveAllChanges() {
  if (!props.project?.id) {
    return
  }

  const { succeeded } = await secretsStore.saveAllSecretChanges(props.project.id, pendingChanges)
  succeeded.forEach(key => pendingChanges.delete(key))
}

async function discardAllChanges() {
  if (!await confirm({ title: "Discard Changes", message: "Are you sure you want to discard all pending changes?", confirmLabel: "Discard", variant: "warning" })) {
    return
  }
  pendingChanges.clear()
}

function exportToEnv(env: string | null | undefined) {
  if (!env || !props.project?.id) {
    return { success: false, error: "Environment or project not specified" }
  }

  const values: Record<string, string> = {}
  for (const s of secrets.value.filter((s: Secret) => s.projectId === props.project?.id)) {
    const value = s.values?.find((v: SecretValue) => v.environment.toLowerCase() === env.toLowerCase())?.value
    if (value) {
      values[s.key] = value
    }
  }
  if (!Object.keys(values).length) {
    return { success: false, error: "No secrets found for this environment" }
  }

  const a = document.createElement("a")
  a.href = URL.createObjectURL(new Blob([`${formatEnvText(values)}\n`], { type: "text/plain" }))
  a.download = `.env.${env.toLowerCase()}`
  a.click()
  return { success: true }
}

onBeforeRouteLeave(() => {
  if (hasPendingChanges.value) {
    return confirm({ title: "Unsaved Changes", message: "You have unsaved changes. Are you sure you want to leave?", confirmLabel: "Leave", variant: "danger" })
  }

  return true
})

// Get secrets when project changes
watch(() => props.project?.id, async (id, prevId) => {
  if (!id) {
    return
  }
  if (prevId && prevId !== id) {
    pendingChanges.clear()
    activeTagFilter.value = null
    searchQuery.value = ""
  }

  secrets.value = []
  await secretsStore.getProjectSecrets(id)
}, { immediate: true })

defineExpose({ hasPendingChanges })
</script>
