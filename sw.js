/* ReadyJake RC4: network-only service worker, no private record caching. */
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('push', event => {
  // Do not display untrusted payload content, private messages, or incident details.
  let data = {};
  try { data = event.data?.json() || {}; } catch (_) {}
  const labels = {
    messages: 'New message', replies: 'New reply', critical: 'Important department notice',
    cancellations: 'Event cancelled', events: 'New calendar event', registrations: 'New account registered', membership_requests: 'New membership request', department_requests: 'New department application', test: 'Test notification'
  };
  const category = Object.prototype.hasOwnProperty.call(labels,data.category) ? data.category : '';
  const body = category === 'test' ? 'Your ReadyJake phone notifications are working.' : 'Open ReadyJake to view the update.';
  event.waitUntil(self.registration.showNotification('ReadyJake — '+(labels[category] || 'New update'), {
    body, icon: new URL('icon-192.png',self.registration.scope).href,
    badge: new URL('icon-192.png',self.registration.scope).href,
    ...(typeof data.id === 'string' && /^[0-9a-f-]{36}$/i.test(data.id) ? {tag:'rj-'+data.id} : {}),
    data: {category}
  }));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async()=>{
    const url = new URL(self.registration.scope);
    url.searchParams.set('rj_notification','1');
    const windows = await self.clients.matchAll({type:'window',includeUncontrolled:true});
    // Do not navigate a shared station dashboard or discard a user's draft.
    const existing = windows.find(c=>{ const u=new URL(c.url); return u.origin===url.origin && u.pathname===url.pathname && !u.hash.startsWith('#station='); });
    if(existing){await existing.focus();return;}
    await self.clients.openWindow(url.href);
  })());
});
