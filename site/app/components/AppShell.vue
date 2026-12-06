<script setup lang="ts">
import { BookOpen, CircleHelp, FolderKanban, LogOut, Palette, RotateCcw, Settings } from '@lucide/vue'
import { useSidebar } from '@xouyi/elfui'

const route = useRoute()
const supabase = useSupabaseClient()
const { setOpenMobile } = useSidebar()
const { theme, themes, setTheme } = useElfTheme<string>()
const nextTheme = () => setTheme(themes[(themes.indexOf(theme.value) + 1) % themes.length] ?? theme.value)
const { summary, refresh: refreshReview } = useReviewSummary()
onMounted(refreshReview)
watch(() => route.path, refreshReview)
const badge = (to: string) => (to === '/review' && summary.value?.due ? summary.value.due : 0)

const nav = [
  { to: '/', label: 'Today', icon: BookOpen, match: (p: string) => p === '/' },
  { to: '/projects', label: 'Projects', icon: FolderKanban, match: (p: string) => p.startsWith('/projects') },
  { to: '/review', label: 'Review', icon: RotateCcw, match: (p: string) => p.startsWith('/review') },
  { to: '/settings', label: 'Settings', icon: Settings, match: (p: string) => p.startsWith('/settings') },
  { to: '/guide', label: 'Guide', icon: CircleHelp, match: (p: string) => p.startsWith('/guide') },
]

async function signOut() {
  await supabase.auth.signOut()
  await navigateTo('/login', { replace: true })
}
</script>

<template>
    <ElfSidebar collapsible="icon" label="Main navigation" description="Move between edo pages">
      <ElfSidebarHeader>
        <ElfSidebarMenu>
          <ElfSidebarMenuItem>
            <ElfSidebarMenuButton size="lg" as-child tooltip="edo">
              <NuxtLink to="/" @click="setOpenMobile(false)">
                <span class="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary text-base font-bold text-primary-foreground">e</span>
                <span class="text-base font-semibold">edo</span>
              </NuxtLink>
            </ElfSidebarMenuButton>
          </ElfSidebarMenuItem>
        </ElfSidebarMenu>
      </ElfSidebarHeader>
      <ElfSidebarContent>
        <ElfSidebarGroup>
          <ElfSidebarGroupLabel>Learn</ElfSidebarGroupLabel>
          <ElfSidebarGroupContent>
            <ElfSidebarMenu>
              <ElfSidebarMenuItem v-for="item in nav" :key="item.to">
                <ElfSidebarMenuButton as-child :is-active="item.match(route.path)" :tooltip="item.label">
                  <NuxtLink :to="item.to" @click="setOpenMobile(false)">
                    <component :is="item.icon" />
                    <span>{{ item.label }}</span>
                  </NuxtLink>
                </ElfSidebarMenuButton>
                <ElfSidebarMenuBadge v-if="badge(item.to)">{{ badge(item.to) }}</ElfSidebarMenuBadge>
              </ElfSidebarMenuItem>
            </ElfSidebarMenu>
          </ElfSidebarGroupContent>
        </ElfSidebarGroup>
      </ElfSidebarContent>
      <ElfSidebarFooter>
        <ElfSidebarMenu>
          <ElfSidebarMenuItem>
            <ElfSidebarMenuButton :tooltip="`Theme: ${theme}`" @click="nextTheme">
              <Palette />
              <span>Theme</span>
              <span class="ml-auto text-xs capitalize text-muted-foreground">{{ theme }}</span>
            </ElfSidebarMenuButton>
          </ElfSidebarMenuItem>
          <ElfSidebarMenuItem>
            <ElfSidebarMenuButton tooltip="Sign out" @click="signOut">
              <LogOut />
              <span>Sign out</span>
            </ElfSidebarMenuButton>
          </ElfSidebarMenuItem>
        </ElfSidebarMenu>
      </ElfSidebarFooter>
      <ElfSidebarRail />
    </ElfSidebar>

    <ElfSidebarInset class="min-w-0">
      <header class="sticky top-0 z-30 flex h-12 items-center gap-2 border-b bg-background/90 px-3 backdrop-blur md:hidden">
        <ElfSidebarTrigger />
        <span class="font-semibold">edo</span>
      </header>
      <header class="hidden h-12 items-center gap-2 px-4 md:flex">
        <ElfSidebarTrigger />
      </header>
      <main class="mx-auto w-full max-w-6xl px-4 pb-24 pt-4 md:px-8 md:pb-10">
        <slot />
      </main>

      <nav
        aria-label="Bottom navigation"
        class="pb-safe fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t bg-background/95 backdrop-blur md:hidden"
      >
        <NuxtLink
          v-for="item in nav"
          :key="item.to"
          :to="item.to"
          :aria-current="item.match(route.path) ? 'page' : undefined"
          class="flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs"
          :class="item.match(route.path) ? 'text-primary' : 'text-muted-foreground'"
        >
          <span class="relative">
            <component :is="item.icon" class="size-5" />
            <ElfBadge v-if="badge(item.to)" class="absolute -right-3 -top-2 h-4 min-w-4 justify-center px-1 text-[10px]">{{ badge(item.to) }}</ElfBadge>
          </span>
          {{ item.label }}
        </NuxtLink>
      </nav>
    </ElfSidebarInset>
</template>
