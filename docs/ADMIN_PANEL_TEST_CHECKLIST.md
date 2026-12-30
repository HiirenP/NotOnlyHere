# Admin panel test checklist

Login: `admin@notonlyhere.local` / `Demo1234!` → `/admin`

## Foundations
- [ ] Safety nav badge shows live open flags + reports count (not always 3)
- [ ] Bell on safety shows indicator when queue non-empty

## Users
- [ ] List loads; search by name/email/username
- [ ] Filter by status (Active / Suspended / Banned / Pending)
- [ ] Filter by role
- [ ] Export CSV
- [ ] Suspend / Ban / Restore with reason
- [ ] Open detail; history shows prior admin actions
- [ ] Non-admin cannot open `/admin/users`

## Roles
- [ ] Roles / Permissions / Team tabs load
- [ ] Assign role by email
- [ ] Remove role (last owner protected)
- [ ] Staff users (moderator/editor/analyst) appear on Team

## Circles
- [ ] List/filter by status
- [ ] Activate / Archive writes audit
- [ ] Feature / Unfeature toggles `adminFeatured`
- [ ] View opens circle page

## Safety
- [ ] AI flags + member reports tabs
- [ ] Review / Dismiss / Actioned with note
- [ ] Actioned hides/deletes target post or comment
- [ ] Reveal anonymous author (reason required) + audit
- [ ] Badge decreases after clearing queue

## Content
- [ ] Blog: create, edit, publish, schedule, unpublish, archive
- [ ] Events tab: list draft/published; create/publish
- [ ] Resources tab: list draft/published; create/publish
- [ ] Broadcasts: create ALL_ACTIVE; appears in history

## Donations
- [ ] List + KPI totals
- [ ] Filter by status
- [ ] Detail drawer
- [ ] Refund shows Stripe unavailable when not configured

## Analytics / Dashboard
- [ ] Date range 7/30/90 changes numbers
- [ ] Tabs Overview / Engagement / Audiences / Safety / Network show real aggregate data
- [ ] Export downloads JSON report

## Audit
- [ ] Search + category filter
- [ ] Export CSV
- [ ] Actions from users/circles/safety/broadcasts appear

## Migration
- [ ] Reconciliation + release readiness load
- [ ] Redirects list/create
- [ ] Latest run summary visible

## Wipe for production
```bash
# empty DB then migrate; create real owner; do NOT run demo seed
npx prisma migrate deploy
```
