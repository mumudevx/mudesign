import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router';

// Every page is lazy-loaded so each route ships as its own chunk.
// Product pages are added here later (one /mudesign:page run per page).
export const routes: RouteRecordRaw[] = [
  { path: '/', name: 'home', component: () => import('./pages/HomePage.vue'), meta: { title: 'Start here' } },
  { path: '/design-system', name: 'design-system', component: () => import('./pages/DesignSystemPage.vue'), meta: { title: 'Design system' } },
  { path: '/ui-library', name: 'ui-library', component: () => import('./pages/UiLibraryPage.vue'), meta: { title: 'UI library' } },
  { path: '/:pathMatch(.*)*', name: 'not-found', component: () => import('./pages/NotFoundPage.vue'), meta: { title: 'Not found' } },
];

export const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior: () => ({ top: 0 }),
});

router.afterEach((to) => {
  document.title = `${to.meta.title ?? 'Halden'} · Halden`;
});
