# Triage App Migration Design

**Date:** 2026-02-26
**Status:** Approved
**Approach:** Surgical Extract into new repo

---

## Context

The Aloha Response Manager (this repo) is being sunsetted. A new, lean **Triage App** will be built as a surgical extract — cherry-picking only Inbox-related code into a fresh repo. The current Lead Flow Handler on Render will be retired.

### System Landscape

| System | Supabase Project | Purpose |
|--------|-----------------|---------|
| Response Manager (this repo) | Project A | Current app — being sunsetted |
| Leads Project | Project B | Property pipeline (scraping, enrichment, outreach) |
| AlohaCRM | Project C | CRM — hosts, deals, properties, sales reps |
| Property Creation App | Separate | Already exists — creates properties |
| Lead Flow Handler | N/A (Render) | **Being retired** |

---

## Architecture

```
Instantly.ai (email campaigns)
    |
    v (sync-instantly-replies)
+------------------------------+
|   New Triage App             |
|   (Inbox-only, fresh repo)   |
|                              |
|   Pages: Inbox, Dashboard,   |
|   Team, Sales Reps,          |
|   Audit Log, Settings        |
|                              |
|   Supabase Project A         |
|   (replies, action_logs)     |
+-------+-------------+-------+
        |             |
   webhook       Supabase INSERT
        |         (handle_this only)
        v             v
+--------------+  +--------------------+
|  AlohaCRM    |  | Booking 10x Helper |
|  (Render)    |  | Supabase project   |
|              |  | (vwpklikxbrlexqjukgbx) |
|  Endpoint:   |  | Table:             |
|  /api/       |  | property_creator   |
|  ingest-lead |  +--------------------+
|              |
|  Creates:    |
|  host ->     |
|  deal ->     |
|  property    |
|              |
|  Supabase    |
|  Project C   |
+--------------+
```

---

## Extraction Scope

### Pages to KEEP (6 + auth)

| Page | Purpose |
|------|---------|
| Inbox | Core triage workflow (list + Kanban + detail panel) |
| Dashboard | Reply-level analytics |
| Team | Team/org management |
| Sales Reps | Sales rep assignments |
| Audit Log | Action trail |
| Settings | Org settings, API keys (simplified) |
| Auth / AcceptInvite | Login, signup, team invites |

### Pages to DROP (7)

LeadCandidates, HandledLeads, Properties, Funnel, SendingAccounts, WebhookErrors, QualityCheck

### Edge Functions to EXTRACT

| Function | Change |
|----------|--------|
| `handle-reply` | **Refactor**: webhook to AlohaCRM + INSERT into `property_creator` table (Booking 10x Helper Supabase). Property creation only on "Handle this", NOT "Send to sales". Both integrations retry 3x with exponential backoff. |
| `sync-instantly-replies` | Keep as-is |
| `fetch-instantly-campaigns` | Keep as-is |
| `enrich-reply-data` | Keep as-is |
| `extract-contact-info` | Keep as-is |
| `classify-property-type` | Keep as-is |
| `translate-to-english` | Keep as-is |
| `send-team-invitation` | Keep as-is |
| `process-sync-jobs` | Keep as-is |
| `bulk-re-enrich-replies` | Keep as-is |
| `add-to-blocklist` | Keep as-is |

### Edge Functions to DROP (~15)

`send-lead-flow-webhook`, `resend-lead-flow-webhooks`, `resend-single-webhook`, `repair-broken-replies`, `accept-lead-candidate`, `enrich-lead-candidates`, `check-hubspot-duplicate`, `backfill-properties`, `backfill-property-lookup`, `backfill-reject-hubspot-matches`, `cleanup-junk-properties`, `sales-assignment-callback`, `bulk-update-hubspot-phones`, `delete-untracked-replies`, `import-csv-tracking`, `fetch-instantly-sending-accounts`

### Hooks to EXTRACT

`useInboxData`, `useDashboardData`, `useInboxSearch`, `useSmartPolling`, `useRetryFetch`, `useNetworkStatus`, `useMaintenanceMode`, `useUserRole`, `useDebounce`, `use-toast`, `use-mobile`

### Hooks to DROP

`useLeadCandidates`, `useHandledLeads`, `useQualityCheckData`, `useFunnelData`, `useSupplementaryLeadData`, `useAddManualLead`, `useUpdateHandledLead`

---

## handle-reply Refactor

### Current Flow
```
Analyst triages -> handle-reply -> fires webhook to Lead Flow Handler
```

### New Flow
```
Analyst triages -> handle-reply ->
  1. UPDATE replies.status (same as today)
  2. POST webhook to AlohaCRM /api/ingest-lead (both actions, 3x retry)
  3. INSERT into property_creator table in Booking 10x Helper Supabase
     (handle_this ONLY, 3x retry)
  4. LOG action to action_logs (success or failure after retries exhausted)
```

### Sales Rep Assignment Logic

| Action | Assignment |
|--------|-----------|
| **Handle this** | The analyst who clicked becomes the assigned sales rep |
| **Send to sales** | AlohaCRM runs round robin by country (using its `sales_rep_assignments` table) |

### Webhook Payload to AlohaCRM

**"Handle this"** — includes the clicking analyst as assigned rep:

```json
{
  "source": "triage_app",
  "action_type": "handle_this",
  "assigned_sales_email": "analyst-who-clicked@aloha.com",
  "host": {
    "email": "lead_email",
    "first_name": "extracted from reply",
    "last_name": "extracted from reply",
    "phone": "from enriched data",
    "company_name": "from reply",
    "country": "normalized 2-letter code",
    "language": "detected or default"
  },
  "property": {
    "name": "property_name",
    "country": "normalized 2-letter code",
    "city": "from enriched data",
    "property_type": "classified",
    "platform_links": { "booking": "booking_url" },
    "latitude": "number | null",
    "longitude": "number | null"
  },
  "reply_context": {
    "reply_id": "uuid",
    "campaign_name": "string",
    "is_top_property": "boolean"
  }
}
```

**"Send to sales"** — no assigned rep, AlohaCRM does round robin:

```json
{
  "source": "triage_app",
  "action_type": "sent_to_sales",
  "host": { ... },
  "property": { ... },
  "reply_context": { ... }
}
```

### Property Creation App Payload

Property-only data (no lead/CRM fields):

```json
{
  "organizationId": "uuid",
  "source": "triage_app",
  "property": {
    "name": "string",
    "bookingUrl": "string",
    "countryNormalized": "ES",
    "city": "string | null",
    "propertyType": "string | null",
    "propertyClassification": "EXCLUSIVE_PLACE",
    "touristLicense": "string",
    "rating": "string | null",
    "latitude": "number | null",
    "longitude": "number | null"
  },
  "leadEmail": "string",
  "leadName": "string | null",
  "isTopProperty": false
}
```

### New Action Types

| Old | New |
|-----|-----|
| `lead_flow_webhook_sent` | `lead_sent_to_crm` |
| `lead_flow_webhook_failed` | `crm_webhook_failed` |
| `lead_flow_webhook_resent` | _(removed — no resend UI)_ |
| _(new)_ | `property_creation_sent` |
| _(new)_ | `property_creation_failed` |

---

## Config & Secrets

### Remove

- `LEAD_FLOW_WEBHOOK_URL`
- `LEAD_FLOW_WEBHOOK_SECRET`

### Add

- `ALOHA_CRM_WEBHOOK_URL` — AlohaCRM's `/api/ingest-lead` endpoint
- `ALOHA_CRM_WEBHOOK_SECRET` — shared token sent as `X-Webhook-Secret` header (generate with `openssl rand -hex 32`)
- `BOOKING10X_HELPER_SUPABASE_URL` — `https://vwpklikxbrlexqjukgbx.supabase.co`
- `BOOKING10X_HELPER_SUPABASE_KEY` — Booking 10x Helper service role key (for `property_creator` INSERT)

---

## Frontend Changes (in new triage app)

### Sidebar
6 items: Inbox, Dashboard, Team, Sales Reps, Audit Log, Settings

### Settings Page (simplified)
- Organization tab (keep)
- API Keys tab (keep — Instantly key)
- Team tab (keep)
- **Remove**: Webhook Resend tab, Supplementary Leads tab, CSV Import tab

### Inbox
- Remove webhook-related toasts ("webhook sent", "webhook skipped")
- Replace with CRM-related toasts ("Lead sent to CRM", "Property creation sent")
- Remove any references to WebhookErrors page

---

## Differences from Today

| Aspect | Today | After Migration |
|--------|-------|----------------|
| Webhook target | Lead Flow Handler (Render) | AlohaCRM `/api/ingest-lead` |
| Property creation | Part of Lead Flow Handler | Direct INSERT into `property_creator` table (Booking 10x Helper Supabase) — "Handle this" only |
| Sales assignment (Handle this) | Analyst assigned in edge function | Analyst sent in payload, CRM creates deal |
| Sales assignment (Send to sales) | Round robin in edge function | AlohaCRM does round robin by country |
| Retry/resend | WebhookErrors page + resend edge functions | Simplified — just retry to AlohaCRM |
| Lead Flow Handler | Running on Render | **Retired** |
| App repo | This repo (aloha-response-manager) | New repo (surgical extract) |

---

## Open Items

- [ ] AlohaCRM team to build `/api/ingest-lead` endpoint
- [ ] Confirm Property Creation App endpoint URL and auth method
- [ ] Define error handling: what happens if AlohaCRM webhook fails?
- [ ] Decide whether to keep a simple retry mechanism or drop retries entirely

---

**Document version:** 1.0
**Approved by:** Michal Tuszynski
