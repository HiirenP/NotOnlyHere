# Admin Panel Guide

This guide covers the **admin console** at `/admin`.  
**Part A** is for operators. **Part B** documents each module, permissions, and APIs.

Members cannot open this console unless their account has an admin role.

---

# Part A — Admin user manual

## A1. Who can sign in

1. Sign in with a staff account that has an admin role.
2. Open `/admin`.
3. If you do not have an admin role, you are sent back to the member app.

Roles in the system: Super Admin, Moderator, Staff, Content Editor, Analyst. Each role can only perform the actions the API allows. Super Admin can do everything.

## A2. Daily operations checklist

1. Open **Dashboard** and check member/engagement numbers and open AI flags.
2. Open **Safety** and review member reports and AI flags. Write a clear resolution note.
3. Open **Users** if someone must be suspended or restored. Always record a reason.
4. Open **Circles** to archive a harmful circle or restore one.
5. Open **Content** to publish or unpublish blog posts.
6. Open **Audit** if you need a history of admin actions.
7. Open **Donations** or **Analytics** for reporting. Export CSV or an analytics report when needed.

Closing a report or flag **does not** automatically delete a post or ban a person. Take a separate Users or circle action if that is required.

## A3. Manage a member

1. Go to **Users**.
2. Search or filter the loaded list.
3. Open **View** for detail and enforcement history.
4. **Suspend** (temporary restriction), **Ban**, or **Restore**.
5. Enter a reason. The action is written to the audit log and the member’s sessions end if they are no longer active.

You cannot moderate your own account.

## A4. Assign staff roles

1. Go to **Roles & permissions**.
2. Assign a role by email, change a role, or remove a role.
3. Do not remove the last Super Admin. Super Admins cannot remove their own owner role.

## A5. Review safety

1. Go to **Safety**.
2. Choose **AI flags** or **Member reports**.
3. Open an item, then Review, Dismiss, or Mark actioned.
4. Enter a resolution note.
5. Export CSV if you need a record.

## A6. Publish a blog post

1. Go to **Content**.
2. Create or edit a draft (title, excerpt, body).
3. **Publish** to show it on the public blog.
4. **Unpublish** to return it to draft, or **Archive** to remove it from the catalogue.

## A7. Circles, donations, analytics, audit

- **Circles:** search, open the member view, Activate or Archive.
- **Donations:** view and export; you cannot edit payments here.
- **Analytics:** choose 7 / 30 / 90 days, review growth and engagement, export a report.
- **Audit:** search the log of admin actions.

## A8. What members will notice

| You do this | Members experience |
|-------------|--------------------|
| Suspend or ban | They cannot use the app |
| Restore | They can sign in again |
| Archive a circle | The circle is no longer active |
| Publish a blog | The post appears on `/blog` |
| Resolve a report | Usually no automatic change to the post |

---

# Part B — Module documentation

## Screen inventory (verified routes)

| Route | Module |
|-------|--------|
| `/admin` | Dashboard |
| `/admin/analytics` | Analytics |
| `/admin/users` | User list |
| `/admin/users/detail?id=` | User detail |
| `/admin/roles` | Roles and permissions |
| `/admin/circles` | Circle moderation |
| `/admin/safety` | AI flags and member reports |
| `/admin/content` | Blog content |
| `/admin/donations` | Donation list |
| `/admin/audit` | Audit log |

## Access model

- UI gate: `requireAdmin` — any of `SUPER_ADMIN`, `STAFF`, `MODERATOR`, `CONTENT_EDITOR`, `ANALYST`.
- API gate: `AdminGuard` + permission string. Missing permission → 403.
- Browser calls `/api/admin/...`; BFF forwards to `/api/v1/admin/...`.

Seeded permissions are listed in [BUSINESS_LOGIC.md](./BUSINESS_LOGIC.md).

---

## B1. Dashboard — `/admin`

**Purpose:** Operational snapshot.  
**Live data:** user analytics, engagement analytics, open AI flags.  
**Limitation:** extra tabs and date filter do not change the data.  
**APIs:** `GET /admin/analytics/users`, `GET /admin/analytics/engagement`, `GET /admin/ai/flags?status=OPEN`  
**Permissions:** `analytics.read`, `ai_flags.review`

---

## B2. Users — `/admin/users` and `/admin/users/detail?id=`

**Actions:** list, client search/filter/sort, load more, CSV export, suspend, restore; detail also supports ban.  
**APIs:** `GET /admin/users`, `GET /admin/users/:id`, `POST .../suspend|ban|restore`  
**Permissions:** `user.read`, `user.moderate`  
**After action:** status change, sessions revoked if not ACTIVE, audit row.  
**Member impact:** cannot sign in while suspended or banned.  
**Note:** API supports `q` and `status`; the UI filters the loaded page.

---

## B3. Roles — `/admin/roles`

**Actions:** view role overview, static permission matrix, assign/remove roles.  
**APIs:** `GET /admin/roles` (`*`), `POST /admin/roles/assign`, `DELETE /admin/roles/assign/:userId/:roleKey`  
**Permission:** `role.assign`  
**Rules:** last Super Admin protected; no self-demote of owner.

---

## B4. Circles — `/admin/circles`

**Actions:** list, search/filter loaded rows, activate, archive, open member circle page.  
**APIs:** `GET /admin/circles`, `POST /admin/circles/:id/activate|archive`  
**Permissions:** `user.read`, `user.moderate`  
**Member impact:** archived circles are no longer active.  
**Note:** these circle status changes do not write an audit log.

---

## B5. Safety — `/admin/safety`

**Tabs:** AI flags and member reports.  
**Actions:** search/filter, review, dismiss, mark actioned, CSV export. Resolution note required.  
**APIs:** `GET/PATCH /admin/ai/flags`, `GET/PATCH /admin/reports`  
**Permissions:** `ai_flags.review`, `member_reports.review`  
**After action:** status and reviewer stored. Content is **not** auto-removed.

---

## B6. Content — `/admin/content`

**Scope:** blog posts (not member feed posts).  
**Actions:** list, search, create/edit draft, publish, unpublish, archive, view public post.  
**APIs:** `/admin/blogs` CRUD, publish, unpublish. Schedule API exists but is not in this UI.  
**Permissions:** `blog.read`, `blog.write`, `blog.publish`  
**Member/public impact:** published posts appear on `/blog`.

---

## B7. Donations — `/admin/donations`

**Actions:** list, search, filter, load more, CSV. Read-only. Stats are computed from the loaded page.  
**API:** `GET /admin/donations`  
**Permission:** `donation.read`

---

## B8. Analytics — `/admin/analytics`

**Actions:** date range 7/30/90, growth vs engagement, funnel, event table, export report.  
**APIs:** users, engagement, funnel, `POST /admin/analytics/exports`  
**Permissions:** `analytics.read`, `analytics.export`

---

## B9. Audit — `/admin/audit`

**Actions:** read-only list, search, category filter, load more.  
**API:** `GET /admin/audit-logs`  
**Permission:** `audit.read`

---

## B10. Capabilities with API but no console screen

| Capability | API | Permission |
|------------|-----|------------|
| Broadcasts | `POST/GET /admin/broadcasts` | `broadcast.create` / `broadcast.read` |
| Migration | `/admin/migration/*` | `migration.read` / `migration.write` |
| Reveal anonymous author | `POST /admin/anonymous-authors/:type/:id/reveal` | `anonymous_identity.reveal` |
| Create resource | `POST /resources` | `resource.write` |
| Create/update/delete events | `/events` write routes | `event.write` (also on member Events UI for staff) |

Legacy `/app/admin/*` routes redirect into `/admin`.

---

## B11. Forms and validation (admin)

| Action | Required input |
|--------|----------------|
| Suspend / ban / restore | Reason (UI requires a reason) |
| Report / flag resolution | Status + resolution note |
| Role assign | Email or user id + role key |
| Blog draft | Title, excerpt, body fields as implemented on the form |
| Analytics export | Report type + idempotency key |

---

## Related documents

- [BUSINESS_LOGIC.md](./BUSINESS_LOGIC.md)
- [BACKEND_API_DOCUMENTATION.md](./BACKEND_API_DOCUMENTATION.md)
- [FEATURE_WORKFLOWS.md](./FEATURE_WORKFLOWS.md)
- [KNOWN_LIMITATIONS.md](./KNOWN_LIMITATIONS.md)
