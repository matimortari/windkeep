<template>
  <div class="fixed top-0 left-1/2 z-40 w-full -translate-x-1/2">
    <div class="flex flex-row items-center justify-between border-b bg-card/50 p-2 backdrop-blur-xl">
      <nav class="navigation-group text-sm" aria-label="Breadcrumbs Navigation">
        <nuxt-link to="/">
          <img src="/assets/symbol.png" alt="Logo" width="35">
        </nuxt-link>

        <p v-if="user?.name" class="text-caption hidden md:block">
          {{ user.name }}
        </p>
        <div v-else class="hidden h-4 w-24 animate-pulse rounded-sm bg-muted md:block" />
        <span class="hidden text-muted-foreground md:block">/</span>

        <div ref="dropdownRef" class="relative min-w-0">
          <button type="button" class="navigation-group max-w-32 min-w-0 gap-1! md:max-w-48" aria-label="Select Organization" @click="isDropdownOpen = !isDropdownOpen">
            <span v-if="activeOrg?.name" class="text-caption truncate">{{ activeOrg.name }}</span>
            <span v-else class="inline-block h-4 w-20 shrink-0 animate-pulse rounded-sm bg-muted" />
            <icon
              v-if="activeOrg" name="ph:caret-down-bold"
              size="15" class="transition-transform"
              :class="isDropdownOpen ? 'rotate-180' : 'rotate-0'"
            />
          </button>

          <transition name="dropdown">
            <ul v-if="isDropdownOpen" class="dropdown-menu right-auto! left-0!" role="menu">
              <li v-for="org in orgs" :key="org.id" class="whitespace-nowrap">
                <button
                  type="button" class="w-full truncate rounded-lg p-2 text-left hover:bg-muted/60"
                  role="menuitem" :class="org.id === activeOrg?.id ? 'bg-muted' : ''"
                  @click="org.id && handleSetActiveOrg(org.id)"
                >
                  {{ org.name }}
                </button>
              </li>

              <li>
                <nuxt-link to="/onboarding" class="navigation-group group rounded-lg p-2 whitespace-nowrap hover:bg-muted/60" role="menuitem">
                  <icon name="ph:plus-bold" size="20" class="text-primary transition-transform group-hover:scale-125" />
                  <span class="font-semibold">Create Organization</span>
                </nuxt-link>
              </li>
            </ul>
          </transition>
        </div>

        <p class="hidden md:flex md:items-center md:gap-2">
          <span class="text-muted-foreground">/</span>
          <span v-if="currentPage && activeOrg" class="text-caption capitalize">{{ currentPage }}</span>
          <span v-else class="inline-block h-4 w-16 animate-pulse rounded-sm bg-muted" />
        </p>
      </nav>

      <nav class="navigation-group" aria-label="User Actions">
        <nuxt-link to="/admin/preferences" aria-label="User Preferences" class="btn">
          <img v-if="user?.image" :src="user.image" alt="Avatar" class="size-5 rounded-full border">
          <icon v-else name="ph:user-circle-gear-bold" size="20" />
        </nuxt-link>
        <button type="button" aria-label="Toggle Theme" class="btn" @click="toggleTheme()">
          <icon :name="themeIcon" size="20" />
        </button>
        <button type="button" class="btn md:hidden!" aria-label="Toggle Sidebar" @click="emit('toggleSidebar')">
          <icon name="ph:list-bold" size="20" />
        </button>
        <button type="button" class="btn" aria-label="Sign Out" @click="signOut">
          <icon name="ph:sign-out-bold" size="20" />
        </button>
      </nav>
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  orgs: Array<Organization> | null
}>()

const emit = defineEmits<{ toggleSidebar: [] }>()

const { toggleTheme, themeIcon } = useTheme()
const { signOut } = useSession()
const route = useRoute()
const router = useRouter()
const orgStore = useOrgStore()
const { activeOrg, organizations } = storeToRefs(orgStore)
const { user } = storeToRefs(useUserStore())
const isDropdownOpen = ref(false)
const dropdownRef = ref<HTMLElement | null>(null)
useClickOutside(dropdownRef, () => isDropdownOpen.value = false, { escapeKey: true })

const currentPage = computed(() => {
  const segments = route.path.split("/").filter(Boolean)
  let page = segments.length ? segments.at(-1) : "home"
  page = (page ?? "home").replaceAll("-", " ")

  return page.replace(/\b\w/g, l => l.toUpperCase())
})

async function handleSetActiveOrg(orgId: string) {
  if (!orgId) {
    return
  }

  isDropdownOpen.value = false
  if (!organizations.value.some((o: Organization) => o.id === orgId)) {
    await orgStore.getOrg(orgId)
  }

  orgStore.setActiveOrg(orgId)
  router.go(0)
}
</script>
