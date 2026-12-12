<script setup lang="ts">
import { ArrowLeft, BookOpen, CircleHelp, FolderKanban, LogOut, Palette, RotateCcw, Search, Settings, ALargeSmall } from '@lucide/vue'
import { useSidebar } from '@xouyi/elfui'

const route = useRoute()
const supabase = useSupabaseClient()
const { setOpenMobile, setOpen } = useSidebar()
const { theme, themes, setTheme } = useElfTheme<string>()
const nextTheme = () => setTheme(themes[(themes.indexOf(theme.value) + 1) % themes.length] ?? theme.value)
const { summary, refresh: refreshReview } = useReviewSummary()
const { chrome } = useChrome()
const viewport = useViewportWatcher()
const devBanner = useState<string | null>('edo-dev-banner', () => null)

// Decide the sidebar's final state before the first paint (see main.css, "sidebar: first paint on tablets"): same rule as onMounted below.
useHead({
  script: [{
    key: 'edo-sidebar-init',
    tagPriority: 'critical',
    innerHTML: "try{var w=innerWidth,s=localStorage.getItem('edo-sidebar');if(w>=768&&!(s==='true'||(s!=='false'&&w>=1280)))document.documentElement.setAttribute('data-sb','icon')}catch(e){}",
  }],
})

const nav = [
  { to: '/', label: 'Today', icon: BookOpen, match: (p: string) => p === '/' },
  { to: '/projects', label: 'Projects', icon: FolderKanban, match: (p: string) => p.startsWith('/projects') },
  { to: '/review', label: 'Review', icon: RotateCcw, match: (p: string) => p.startsWith('/review') },
  { to: '/settings', label: 'Settings', icon: Settings, match: (p: string) => p.startsWith('/settings') },
  { to: '/guide', label: 'Guide', icon: CircleHelp, match: (p: string) => p.startsWith('/guide') },
]
// Four items fit a thumb; Guide stays in the sidebar sheet and the command palette.
const tabs = nav.filter((n) => n.to !== '/guide')
const badge = (to: string) => (to === '/review' && summary.value?.due ? summary.value.due : 0)
const current = computed(() => nav.find((n) => n.match(route.path)))

// ---- the top bar and the bottom bars hide while the page scrolls down and return on the way up ----------------
let lastY = 0
function onScroll() {
  const y = window.scrollY
  const dy = y - lastY
  if (y < 56) chrome.value.hidden = false
  // Jumps of several screens are programmatic (restoring a position, anchors): they do not mean the reader is scrolling on.
  else if (Math.abs(dy) > 400) { /* ignore */ }
  else if (dy > 10) chrome.value.hidden = true
  else if (dy < -10) chrome.value.hidden = false
  if (Math.abs(dy) > 10 || y < 56) lastY = y
}
// Only the reader hides the bars on desktop too; other pages keep them (they have no long text to read).
const hideBars = computed(() => chrome.value.hidden && (chrome.value.immersive || viewport.value !== 'desktop'))

// ---- page entrance animation, restarted after every navigation ------------------------------------------------
const main = ref<HTMLElement | null>(null)
useScrollFades(main)
const nuxtApp = useNuxtApp()
nuxtApp.hook('page:finish', () => {
  const el = main.value
  if (!el) return
  el.classList.remove('page-in')
  void el.offsetWidth
  el.classList.add('page-in')
})
// Not a full reset: the shell's route can switch only after the new page has mounted and set its own chrome (the reader does);
// pages that take over the chrome give it back when they unmount.
watch(() => route.path, () => {
  chrome.value.hidden = false
  lastY = 0
  void refreshReview()
})

// ---- command palette ------------------------------------------------------------------------------------------
const palette = ref(false)
interface Outline { projects: { slug: string; title: string }[]; lessons: { project: { slug: string; title: string }; slug: string; title: string; minutes: number; status: string }[] }
const outline = ref<Outline | null>(null)
const mac = ref(false)
async function openPalette() {
  palette.value = true
  if (!outline.value) {
    try { outline.value = await api<Outline>('/api/app/outline') } catch { /* pages still listed */ }
  }
}
function onKey(e: KeyboardEvent) {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    if (palette.value) palette.value = false
    else void openPalette()
  }
}
async function go(to: string) {
  palette.value = false
  await navigateTo(to)
  // The element that had focus (a button or nothing) is gone or unrelated: start at the new page, not at the top of the document.
  await nextTick()
  main.value?.focus({ preventScroll: true })
}

// Entrance animations are armed only while the page is visible and motion is allowed (see main.css, .motion-ok).
function armMotion() {
  document.documentElement.classList.toggle('motion-ok', document.visibilityState === 'visible' && !matchMedia('(prefers-reduced-motion: reduce)').matches)
}

onMounted(() => {
  armMotion()
  document.addEventListener('visibilitychange', armMotion)
  void refreshReview()
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('keydown', onKey)
  mac.value = /Mac|iPhone|iPad/.test(navigator.platform)
  // Phones use the off-canvas sheet; tablets start as an icon rail, large screens start open. A choice already made wins.
  try {
    if (localStorage.getItem('edo-sidebar') === null) setOpen(window.innerWidth >= 1280)
  } catch { /* storage blocked: keep the provider default */ }
  // The sidebar component now draws the final state itself: drop the pre-paint override once that has rendered.
  void nextTick(() => setTimeout(() => document.documentElement.removeAttribute('data-sb'), 0))
})
onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll)
  window.removeEventListener('keydown', onKey)
  document.removeEventListener('visibilitychange', armMotion)
})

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
              <EdoLogo wordmark :size="26" class="text-primary [&>span:last-child]:text-foreground" />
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
          <ElfSidebarMenuButton tooltip="Search lessons (Ctrl K)" @click="openPalette">
            <Search />
            <!-- The label must stay the last span (the icon rail hides it); extras sit before it and are ordered to the end. -->
            <ElfKbd class="order-last ml-auto hidden group-data-[collapsible=icon]:!hidden lg:inline-flex">{{ mac ? '⌘K' : 'Ctrl K' }}</ElfKbd>
            <span>Search</span>
          </ElfSidebarMenuButton>
        </ElfSidebarMenuItem>
        <ElfSidebarMenuItem>
          <ElfSidebarMenuButton :tooltip="`Theme: ${theme}`" @click="nextTheme">
            <Palette />
            <em class="order-last ml-auto text-xs capitalize not-italic text-muted-foreground group-data-[collapsible=icon]:hidden">{{ theme }}</em>
            <span>Theme</span>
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
    <!-- Fixture mode (dev only): a thin tab at the top centre, above everything, so sample data is never mistaken for real data. -->
    <div v-if="devBanner" class="pointer-events-none fixed bottom-0 right-2 z-[80] hidden rounded-t-md bg-warning px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-warning-foreground shadow md:block" role="status">{{ devBanner }}</div>
    <div v-if="devBanner" class="pointer-events-none fixed left-1/2 top-0 z-[80] -translate-x-1/2 rounded-b bg-warning px-2 text-[9px] font-bold uppercase leading-3 tracking-wide text-warning-foreground md:hidden" role="status">{{ devBanner }}</div>

    <header
      class="chrome-slide sticky top-0 z-30 border-b bg-background/90 backdrop-blur"
      :class="hideBars && '-translate-y-full'"
      :inert="hideBars || undefined"
    >
      <div class="pt-safe">
        <div class="flex h-14 items-center gap-1 px-2 md:px-4">
          <ElfSidebarTrigger class="size-11 shrink-0" />
          <ElfButton v-if="chrome.back" as-child variant="ghost" size="icon" class="size-11 shrink-0" aria-label="Back">
            <NuxtLink :to="chrome.back"><ArrowLeft /></NuxtLink>
          </ElfButton>
          <div class="min-w-0 flex-1 px-1">
            <template v-if="chrome.title">
              <p class="truncate text-sm font-semibold leading-tight">{{ chrome.title }}</p>
              <p v-if="chrome.sub" class="truncate text-xs leading-tight text-muted-foreground" aria-live="off">{{ chrome.sub }}</p>
            </template>
            <template v-else>
              <NuxtLink to="/" class="inline-flex min-h-11 items-center md:hidden" aria-label="edo, Today"><EdoLogo wordmark :size="22" class="text-primary [&>span:last-child]:text-foreground" /></NuxtLink>
              <p class="hidden truncate text-sm font-medium text-muted-foreground md:block lg:invisible">{{ current?.label }}</p>
            </template>
          </div>
          <ElfButton v-if="chrome.reader" variant="ghost" size="icon" class="size-11 shrink-0" aria-label="Reading settings" @click="chrome.settingsOpen = true">
            <ALargeSmall class="size-6" />
          </ElfButton>
          <!-- Touch and small screens: a visible search trigger (the keyboard shortcut and the wide button are for large screens). -->
          <ElfButton v-if="!chrome.reader || viewport !== 'phone'" variant="ghost" size="icon" class="size-11 shrink-0 lg:hidden" aria-label="Search lessons and pages" @click="openPalette">
            <Search class="size-5" />
          </ElfButton>
          <ElfButton variant="ghost" size="sm" class="hidden h-9 gap-2 text-muted-foreground pointer-coarse:h-11 lg:inline-flex" aria-label="Search lessons and pages" @click="openPalette">
            <Search class="size-4" /><span>Search</span><ElfKbd>{{ mac ? '⌘K' : 'Ctrl K' }}</ElfKbd>
          </ElfButton>
        </div>
      </div>
    </header>

    <main
      ref="main"
      tabindex="-1"
      class="mx-auto w-full outline-none px-4 pt-4 md:px-8 md:pb-10"
      :class="[chrome.wide ? 'max-w-[92rem]' : 'max-w-6xl 2xl:max-w-[96rem]', chrome.reader ? 'pb-28' : chrome.immersive ? 'pb-[calc(1.5rem+env(safe-area-inset-bottom))]' : 'pb-[calc(5.5rem+env(safe-area-inset-bottom))]']"
    >
      <slot />
    </main>

    <nav
      v-if="!chrome.immersive || viewport !== 'phone'"
      aria-label="Bottom navigation"
      class="chrome-slide pb-safe fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t bg-background/95 backdrop-blur md:hidden"
      :class="hideBars && 'translate-y-full'"
      :inert="hideBars || undefined"
    >
      <NuxtLink
        v-for="item in tabs"
        :key="item.to"
        :to="item.to"
        :aria-current="item.match(route.path) ? 'page' : undefined"
        class="flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs transition-colors active:bg-accent"
        :class="item.match(route.path) ? 'font-medium text-primary' : 'text-muted-foreground'"
      >
        <span class="relative">
          <component :is="item.icon" class="size-5" />
          <ElfBadge v-if="badge(item.to)" class="absolute -right-3 -top-2 h-4 min-w-4 justify-center px-1 text-[10px]">{{ badge(item.to) }}</ElfBadge>
        </span>
        {{ item.label }}
      </NuxtLink>
    </nav>

    <ElfCommandDialog v-model:open="palette" title="Search" description="Jump to a lesson or a page">
      <ElfCommandInput placeholder="Search lessons and pages" />
      <ElfCommandList>
        <ElfCommandEmpty>Nothing found.</ElfCommandEmpty>
        <ElfCommandGroup heading="Pages">
          <ElfCommandItem v-for="item in nav" :key="item.to" :value="`page ${item.label}`" @select="go(item.to)">
            <component :is="item.icon" />{{ item.label }}
          </ElfCommandItem>
        </ElfCommandGroup>
        <ElfCommandGroup v-if="outline?.lessons.length" heading="Lessons">
          <ElfCommandItem
            v-for="l in outline.lessons"
            :key="l.project.slug + l.slug"
            :value="`${l.title} ${l.project.title}`"
            @select="go(`/projects/${l.project.slug}/${l.slug}`)"
          >
            <span class="min-w-0 flex-1 truncate">{{ l.title }}</span>
            <span class="shrink-0 text-xs text-muted-foreground">{{ l.project.title }} · {{ l.status === 'done' ? 'done' : `${l.minutes} min` }}</span>
          </ElfCommandItem>
        </ElfCommandGroup>
      </ElfCommandList>
    </ElfCommandDialog>
  </ElfSidebarInset>
</template>
