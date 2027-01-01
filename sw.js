/* ReadyJake RC578: network-only service worker, no private record caching. */
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('push', event => {
  // Do not display untrusted payload content, private messages, or incident details.
  let data = {};
  try { data = event.data?.json() || {}; } catch (_) {}
  const labels = {
    messages: 'New message', replies: 'New reply', critical: 'Important department notice',
    cancellations: 'Event cancelled', events: 'New calendar event', registrations: 'New account registered', membership_requests: 'New membership request', department_requests: 'New department application', availability_daily: 'Update response availability', availability_expired: 'Availability period ended', test: 'Test notification'
  };
  const category = Object.prototype.hasOwnProperty.call(labels,data.category) ? data.category : '';
  const body = category === 'test' ? 'Your ReadyJake phone notifications are working.'
    : category === 'availability_daily' ? 'Take a moment to update your response availability today.'
    : category === 'availability_expired' ? 'Your selected availability period has ended. Please set your current status.'
    : 'Open ReadyJake to view the update.';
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
    const isWeather=event.notification.data?.category==='weather';
    const isAvailability=['availability_daily','availability_expired'].includes(event.notification.data?.category);
    url.searchParams.set(isWeather?'rj_weather':isAvailability?'rj_availability':'rj_notification','1');
    const windows = await self.clients.matchAll({type:'window',includeUncontrolled:true});
    // Do not navigate a shared station dashboard or discard a user's draft.
    const existing = windows.find(c=>{ const u=new URL(c.url); return u.origin===url.origin && u.pathname===url.pathname && !u.hash.startsWith('#station='); });
    if(existing){await existing.focus();if(isWeather)existing.postMessage({type:'rj574_weather'});else if(isAvailability)existing.postMessage({type:'rj562_availability_reminder'});return;}
    await self.clients.openWindow(url.href);
  })());
});
