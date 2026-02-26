# AlohaCRM `/api/ingest-lead` Endpoint Spec

**Date:** 2026-02-26
**Status:** To be built
**Consumer:** Aloha Triage App (`handle-reply` edge function)

---

## Overview

AlohaCRM needs an HTTP endpoint that receives triaged leads from the Triage App and creates the appropriate records in its database (hosts, deals, properties).

---

## Endpoint

```
POST /api/ingest-lead
Content-Type: application/json
X-Webhook-Secret: <shared-secret>
```

### Authentication

The endpoint MUST validate the `X-Webhook-Secret` header against a stored secret. Reject with `401 Unauthorized` if missing or invalid.

### Rate Limiting

Not required initially — the triage app sends ~50-100 leads/day max.

---

## Request Payload

```json
{
  "source": "triage_app",
  "action_type": "handle_this | sent_to_sales",

  "assigned_sales_email": "analyst@alohacamp.com",

  "host": {
    "email": "hotel@example.com",
    "first_name": "John",
    "last_name": "Manager",
    "phone": "+34600123456",
    "company_name": "Hotel Example SL",
    "country": "ES",
    "language": null
  },

  "property": {
    "name": "Hotel Example",
    "country": "ES",
    "city": "Barcelona",
    "property_type": "hotel",
    "platform_links": {
      "booking": "https://www.booking.com/hotel/es/example.html"
    },
    "latitude": 41.3851,
    "longitude": 2.1734
  },

  "reply_context": {
    "reply_id": "uuid-from-triage-app",
    "campaign_name": "ES_Hotels_Q1_2026",
    "is_top_property": false
  }
}
```

### Field Details

| Field | Type | Required | Notes |
|-------|------|----------|-------|
| `source` | string | Yes | Always `"triage_app"` |
| `action_type` | string | Yes | `"handle_this"` or `"sent_to_sales"` |
| `assigned_sales_email` | string | Conditional | **Present only when `action_type = "handle_this"`**. The analyst who clicked "Handle this" becomes the assigned sales rep. |
| `host.email` | string | Yes | Lead's email address. Use for deduplication. |
| `host.first_name` | string | No | May be null if not extractable from reply |
| `host.last_name` | string | No | May be null |
| `host.phone` | string | No | May be null |
| `host.company_name` | string | No | May be null |
| `host.country` | string | Yes | ISO 3166-1 alpha-2 (e.g., "ES", "DE") |
| `host.language` | string | No | Currently always null, may be populated later |
| `property.name` | string | No | May be null if not extractable |
| `property.country` | string | Yes | Same as host.country |
| `property.city` | string | No | May be null |
| `property.property_type` | string | No | e.g., "hotel", "apartment", "villa" |
| `property.platform_links` | object | No | e.g., `{ "booking": "url" }` |
| `property.latitude` | number | No | May be null |
| `property.longitude` | number | No | May be null |
| `reply_context.reply_id` | string | Yes | UUID from the triage app's `replies` table |
| `reply_context.campaign_name` | string | No | Instantly campaign name |
| `reply_context.is_top_property` | boolean | No | Defaults to false |

---

## Expected Behavior

### When `action_type = "handle_this"`

1. **Find or create `host`** by email (`host.email`)
   - If host exists (email match), update with any new fields (phone, name, etc.)
   - If host doesn't exist, create new host record
   - Set `host.sales_id` to the sales rep matching `assigned_sales_email`

2. **Create `deal`**
   - `deal.name`: Auto-generate, e.g., `"{property.name} - {host.first_name} {host.last_name}"`
   - `deal.stage`: Initial pipeline stage (e.g., `"new"` or `"contacted"`)
   - `deal.pipeline`: `"alohacamp"`
   - `deal.host_id`: Link to found/created host
   - `deal.sales_id`: Link to sales rep matching `assigned_sales_email`

3. **Create or link `property`**
   - If property exists (by name match or platform_links match), link to deal via `deal_properties`
   - If property doesn't exist, create with provided fields
   - `property.host_id`: Link to found/created host
   - `property.sales_id`: Same as deal
   - `property.platform_links`: Store booking URL

4. **Log to `audit_log`**
   - `action`: `"lead_ingested"`
   - `table_name`: `"deals"`
   - `metadata`: Include `reply_context` for traceability

### When `action_type = "sent_to_sales"`

1. **Find or create `host`** by email (same as above but WITHOUT setting sales_id yet)

2. **Run round robin** to assign sales rep
   - Query `sales_rep_assignments` for the lead's `host.country`
   - Pick the next sales rep in rotation
   - Set `host.sales_id` to the assigned rep

3. **Create `deal`** (same as above, but `sales_id` comes from round robin)

4. **Create or link `property`** (same as above)

5. **Log to `audit_log`**

---

## Response

### Success (200 OK)

```json
{
  "success": true,
  "host_id": 123,
  "deal_id": 456,
  "property_id": 789,
  "assigned_sales": {
    "id": 1,
    "name": "Ania Hutyra",
    "email": "a.hutyra@alohacamp.com"
  }
}
```

### Validation Error (400 Bad Request)

```json
{
  "success": false,
  "error": "Missing required field: host.email"
}
```

### Auth Error (401 Unauthorized)

```json
{
  "success": false,
  "error": "Invalid webhook secret"
}
```

### Server Error (500 Internal Server Error)

```json
{
  "success": false,
  "error": "Failed to create deal: ..."
}
```

---

## Idempotency

The endpoint should be **idempotent on `reply_context.reply_id`**:
- If a deal already exists that was created from the same `reply_id`, return the existing records instead of creating duplicates
- This handles the triage app's retry logic (3 retries on failure) safely

Implementation: Store `reply_context.reply_id` in `deals.metadata` or a dedicated column, and check before creating.

---

## Round Robin Logic (for `sent_to_sales`)

```sql
-- Find active sales reps for the country
SELECT s.id, s.first_name, s.last_name, s.email
FROM sales s
JOIN sales_rep_assignments sra ON sra.sales_id = s.id
WHERE sra.country = :country
  AND sra.is_active = true
  AND s.disabled = false
ORDER BY s.id;
```

Track the last assigned rep per country (e.g., in a `round_robin_state` table or in-memory) and rotate through the list.

---

## Database Mapping

| Payload Field | CRM Table | CRM Column |
|--------------|-----------|------------|
| `host.email` | `hosts` | `email_jsonb` (as `[{"email": "...", "type": "work"}]`) |
| `host.first_name` | `hosts` | `first_name` |
| `host.last_name` | `hosts` | `last_name` |
| `host.phone` | `hosts` | `phone_jsonb` (as `[{"phone": "...", "type": "work"}]`) |
| `host.company_name` | `hosts` | Via `agencies` table if company |
| `host.country` | `hosts` | `country` |
| `host.language` | `hosts` | `language` |
| `property.name` | `properties` | `name` |
| `property.country` | `properties` | `country` |
| `property.city` | `properties` | `city` |
| `property.property_type` | `properties` | `property_type` |
| `property.platform_links` | `properties` | `platform_links` (jsonb) |
| `property.latitude` | `properties` | `latitude` |
| `property.longitude` | `properties` | `longitude` |
| `action_type` | `audit_log` | `action` |
| `assigned_sales_email` | `sales` | lookup by `email` |
| `reply_context` | `deals` or `audit_log` | `metadata` (jsonb) |

### Note on `email_jsonb` and `phone_jsonb`

The CRM's `hosts` table stores email and phone as JSONB arrays, not plain strings:

```json
// email_jsonb
[{"email": "hotel@example.com", "type": "work"}]

// phone_jsonb
[{"phone": "+34600123456", "type": "work"}]
```

The endpoint must format these correctly when creating/updating hosts.

---

## Environment Variables (CRM side)

| Variable | Description |
|----------|-------------|
| `INGEST_LEAD_WEBHOOK_SECRET` | Shared secret to validate `X-Webhook-Secret` header |

---

## Testing

1. **Happy path (handle_this)**: Send payload with `action_type: "handle_this"` and `assigned_sales_email`. Verify host, deal, and property are created.
2. **Happy path (sent_to_sales)**: Send payload with `action_type: "sent_to_sales"` (no `assigned_sales_email`). Verify round robin assigns correct sales rep.
3. **Duplicate email**: Send two payloads with same `host.email`. Verify host is reused, not duplicated.
4. **Idempotent retry**: Send same payload (same `reply_context.reply_id`) twice. Verify no duplicate deal.
5. **Missing fields**: Send payload without `host.email`. Verify 400 error.
6. **Invalid secret**: Send with wrong `X-Webhook-Secret`. Verify 401 error.
7. **Round robin rotation**: Send 3 `sent_to_sales` for same country. Verify each gets a different sales rep (cycling through available reps).
