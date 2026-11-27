<template>
  <Dialog :is-open="isOpen" :title="generatedRawToken ? 'Copy Secrets' : 'Generate Token'" @update:is-open="emit('update:isOpen', $event)">
    <template v-if="generatedRawToken">
      <div class="flex flex-col gap-4 md:w-xl">
        <p class="text-caption">
          Copy these into your CI provider. The token won't be shown again after you close this dialog.
        </p>

        <div class="flex min-w-0 flex-col gap-2 rounded-md border bg-muted/30 p-4">
          <div v-for="row in generatedRows" :key="row.name" class="flex min-w-0 flex-col gap-1">
            <div class="navigation-group min-w-0">
              <span class="min-w-0 truncate font-mono text-sm font-medium">{{ row.name }}</span>
              <button type="button" class="shrink-0 cursor-pointer text-muted-foreground" :aria-label="`Copy ${row.name}`" @click="copyValue(row.name, row.value)">
                <icon :name="copyIcons[row.name]?.icon.value || 'ph:copy-bold'" size="15" />
              </button>
            </div>
            <span class="text-caption min-w-0 truncate font-mono!">{{ row.value }}</span>
          </div>
        </div>

        <ul v-if="manualRows.length" class="flex min-w-0 flex-col gap-2">
          <li v-for="row in manualRows" :key="row.name" class="flex min-w-0 flex-col gap-1">
            <span class="min-w-0 truncate font-mono text-sm font-medium">{{ row.name }}</span>
            <span class="text-caption min-w-0">{{ row.placeholder }}</span>
          </li>
        </ul>

        <footer class="flex flex-row items-center justify-end">
          <nav class="navigation-group">
            <button type="button" class="btn-primary" @click="copyAll">
              <icon :name="copyAllIcon.icon.value" size="20" />
              <span>Copy All Secrets</span>
            </button>
          </nav>
        </footer>
      </div>
    </template>

    <form v-else class="flex flex-col gap-4 md:w-xl" @submit.prevent="handleSubmit">
      <div class="flex flex-col items-start gap-1">
        <span class="text-sm font-semibold">Environments</span>
        <span class="text-xs text-muted-foreground">Token can only read secrets from the environments you select.</span>
        <div class="navigation-group flex-wrap">
          <button
            v-for="env in ENVIRONMENTS" :key="env.value"
            type="button" class="btn-ghost"
            :class="form.environments.includes(env.value) ? 'border-secondary! text-secondary!' : ''" @click="toggleEnvironment(env.value)"
          >
            {{ env.label }}
          </button>
        </div>
      </div>

      <div class="grid grid-cols-1 gap-2 md:grid-cols-[1fr_10rem]">
        <div class="flex flex-col gap-1">
          <label for="integration-token-name" class="text-sm font-semibold">Token name</label>
          <input id="integration-token-name" v-model="form.tokenName" type="text" placeholder="e.g. Railway Deploy">
        </div>
        <div class="flex flex-col gap-1">
          <label for="integration-token-expiry" class="text-sm font-semibold">Expires (days)</label>
          <input
            id="integration-token-expiry" v-model.number="form.expiresInDays"
            type="number" min="1"
            max="365" placeholder="Never"
          >
        </div>
      </div>

      <footer class="flex flex-row items-center justify-end">
        <nav class="navigation-group">
          <button type="button" class="btn-ghost" @click="emit('update:isOpen', false)">
            Cancel
          </button>
          <button type="submit" class="btn-success" :disabled="!canSubmit || isSubmitting">
            <icon :name="isSubmitting ? 'ph:circle-notch-bold' : 'ph:arrow-right-bold'" size="20" :class="isSubmitting ? 'animate-spin' : ''" />
            <span>Generate</span>
          </button>
        </nav>
      </footer>
    </form>
  </Dialog>
</template>

<script setup lang="ts">
const props = defineProps<{
  isOpen: boolean
  projectId: string
  integration: IntegrationDefinition | null
}>()

const emit = defineEmits<{
  "update:isOpen": [value: boolean]
  "tokenCreated": [payload: { rawToken: string, environments: Environment[] }]
}>()

const projectStore = useProjectStore()
const isSubmitting = computed(() => projectStore.loading)
const generatedRawToken = ref("")
const generatedEnvironments = ref<Environment[]>([])
const form = ref<{ environments: Environment[], tokenName: string, expiresInDays: number | null }>({
  environments: [],
  tokenName: "",
  expiresInDays: null,
})

const canSubmit = computed(() => form.value.environments.length > 0 && form.value.tokenName.trim().length >= 3)

function environmentPlaceholder(envs: Environment[]): string {
  if (envs.length === 1) {
    return envs[0] ?? ""
  }
  if (envs.length === 2) {
    return `${envs[0]} or ${envs[1]}`
  }
  return `${envs.slice(0, -1).join(", ")}, or ${envs[envs.length - 1]}`
}

const secretRows = computed(() => (props.integration?.secrets ?? []).map((secret) => {
  let value = ""
  let placeholder = secret.placeholder || secret.description
  if (secret.source === "projectId") {
    value = props.projectId
  }
  else if (secret.source === "serviceToken") {
    value = generatedRawToken.value
  }
  else if (secret.source === "environment") {
    const envs = generatedEnvironments.value
    value = envs.length === 1 ? envs[0]! : ""
    if (envs.length > 1) {
      placeholder = environmentPlaceholder(envs)
    }
  }

  return { name: secret.name, value, placeholder }
}))

const generatedRows = computed(() => secretRows.value.filter(row => row.value))
const manualRows = computed(() => secretRows.value.filter(row => !row.value))

const copyIconKeys = [...new Set(INTEGRATIONS.flatMap(item => (item.secrets ?? []).map(secret => secret.name)))]
const copyIcons = Object.fromEntries(copyIconKeys.map(key => [key, useActionIcon("ph:copy-bold")])) as Record<string, ReturnType<typeof useActionIcon>>
const copyAllIcon = useActionIcon("ph:copy-bold")

function toggleEnvironment(env: Environment) {
  const idx = form.value.environments.indexOf(env)
  if (idx === -1) {
    form.value.environments.push(env)
  }
  else {
    form.value.environments.splice(idx, 1)
  }
}

function resetForm() {
  const integration = props.integration
  form.value = {
    environments: [...(integration?.defaultEnvironments ?? ["PRODUCTION"])],
    tokenName: integration?.defaultTokenName ?? integration?.name ?? "",
    expiresInDays: null,
  }
  generatedRawToken.value = ""
  generatedEnvironments.value = []
}

async function copyValue(key: string, value: string) {
  await copyIcons[key]?.triggerCopy(value)
}

async function copyAll() {
  const text = generatedRows.value.map(row => `${row.name}=${row.value}`).join("\n")
  if (text) {
    await copyAllIcon.triggerCopy(text)
  }
}

async function handleSubmit() {
  if (!props.projectId || !canSubmit.value) {
    return
  }

  const environments = [...form.value.environments]
  const days = form.value.expiresInDays
  const res = await projectStore.createProjectServiceToken(props.projectId, {
    name: form.value.tokenName.trim(),
    environment: environments,
    expiresInDays: days && Number(days) > 0 ? Number(days) : undefined,
  })
  if (!res?.rawToken) {
    return
  }

  generatedRawToken.value = res.rawToken
  generatedEnvironments.value = environments
  emit("tokenCreated", { rawToken: res.rawToken, environments })
}

// Reset form when dialog is opened
watch(() => props.isOpen, (open) => {
  if (open) {
    resetForm()
  }
}, { immediate: true })
</script>
