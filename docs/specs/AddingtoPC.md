# Property Creator - Replication Spec

Spec for inserting leads into the `property_creator` table in the **Booking 10x Helper** Supabase project.

---

## 1. Supabase Connection

**Project:** Booking 10x Helper
**Project ID:** `vwpklikxbrlexqjukgbx`
**Table:** `property_creator`

### Environment Variables

| Variable | Description |
|---|---|
| `BOOKING10X_HELPER_SUPABASE_URL` | `https://vwpklikxbrlexqjukgbx.supabase.co` |
| `BOOKING10X_HELPER_SUPABASE_KEY` | Service role key (JWT) |

### Python Client Setup (supabase-py 2.x)

```python
from supabase import create_client, Client
from supabase.client import ClientOptions

# IMPORTANT: Disable auto_refresh_token to prevent header corruption bug
opts = ClientOptions(auto_refresh_token=False, persist_session=False)
client = create_client(SUPABASE_URL, SUPABASE_KEY, options=opts)
```

### Header Corruption Workaround (supabase-py 2.0.3)

GoTrue auth state events silently replace the `Authorization` header with an invalid session token ~6-9 minutes after startup. Call this before **every** `.table()` call:

```python
def _fix_headers(client: Client, key: str) -> None:
    client.postgrest.session.headers.update({
        "apikey": key,
        "Authorization": f"Bearer {key}",
    })
```

If using a newer version of supabase-py, test whether this workaround is still needed.

---

## 2. Insert Payload

```python
data = {
    "source": str,                # "booking" | "airbnb" (derived from booking_url)
    "country": str,               # 2-letter ISO 3166-1 alpha-2 code (e.g. "ES", "DE")
    "owner": str,                 # Owner name mapped from user email (or "")
    "group": str,                 # Property classification (default: "EXCLUSIVE_PLACE")
    "environment": str,           # "production" | "staging"
    "original_urls": list[str],   # JSONB array with the booking/airbnb URL
    "property_name": str | None,  # Optional
    "tourist_license": str | None # Optional
}
```

### Insert Call

```python
_fix_headers(client, SUPABASE_KEY)
response = client.table("property_creator").insert(data).execute()
record = response.data[0]  # Returns the created record with generated `id`
```

> **Note:** A database trigger `normalize_urls_trigger` on the table automatically processes `original_urls` and populates `booking_url` or `airbnb_urls` columns based on the source/country.

---

## 3. Field Derivation Logic

### `source`
Derived from the booking URL content:

```python
source = "booking"
if booking_url and "airbnb" in booking_url.lower():
    source = "airbnb"
```

### `country` (2-letter ISO code)
Must be normalized before insert. Input may be a full country name or already a 2-letter code.

```python
def normalize_country_code(country: str | None) -> str | None:
    if not country:
        return country
    cleaned = country.strip().upper()
    if len(cleaned) == 2:
        return cleaned  # Already a code

    NAME_TO_CODE = {
        "AFGHANISTAN": "AF", "ALBANIA": "AL", "ANDORRA": "AD", "AUSTRIA": "AT",
        "BELGIUM": "BE", "BOSNIA AND HERZEGOVINA": "BA", "BULGARIA": "BG",
        "CROATIA": "HR", "CZECHIA": "CZ", "CZECH REPUBLIC": "CZ",
        "DENMARK": "DK", "ESTONIA": "EE", "FINLAND": "FI", "FRANCE": "FR",
        "GERMANY": "DE", "GREECE": "GR", "HUNGARY": "HU", "ICELAND": "IS",
        "IRELAND": "IE", "ITALY": "IT", "LATVIA": "LV", "LIECHTENSTEIN": "LI",
        "LITHUANIA": "LT", "LUXEMBOURG": "LU", "MALTA": "MT", "MOLDOVA": "MD",
        "MONACO": "MC", "MONTENEGRO": "ME", "NETHERLANDS": "NL",
        "NORTH MACEDONIA": "MK", "NORWAY": "NO", "POLAND": "PL", "PORTUGAL": "PT",
        "ROMANIA": "RO", "RUSSIA": "RU", "SAN MARINO": "SM", "SERBIA": "RS",
        "SLOVAKIA": "SK", "SLOVENIA": "SI", "SPAIN": "ES", "SWEDEN": "SE",
        "SWITZERLAND": "CH", "TURKEY": "TR", "UKRAINE": "UA",
        "UNITED KINGDOM": "GB", "UK": "GB", "KOSOVO": "XK", "BELARUS": "BY",
        "CYPRUS": "CY",
        "UNITED STATES": "US", "USA": "US", "CANADA": "CA", "AUSTRALIA": "AU",
        "BRAZIL": "BR", "ARGENTINA": "AR", "MEXICO": "MX", "JAPAN": "JP",
        "CHINA": "CN", "INDIA": "IN", "SOUTH AFRICA": "ZA",
    }
    return NAME_TO_CODE.get(cleaned, cleaned)
```

**Country extraction priority** (from webhook data):
1. `enriched.country` (from Instantly enrichment)
2. `property.countryNormalized`
3. `property.country`

Country is **required** - reject the lead if missing.

### `owner`
Mapped from the email of the user who clicked "assign to me" / "handle this":

```python
USER_EMAIL_TO_OWNER = {
    "a.hutyra@alohacamp.com": "Ania Hutyra",
    "a.wolniak@alohacamp.com": "Aneta Wolniak",
}
owner = USER_EMAIL_TO_OWNER.get(user_email, "")
```

Update this mapping when adding new team members.

### `group` (property classification)
From `property.propertyClassification` in the webhook. Known values:
- `EXCLUSIVE_PLACE` (default if missing)
- `ROOMS`
- `VEHICLE`
- `CAMPING`

### `original_urls`
A JSON array containing the single booking/airbnb URL:
```python
"original_urls": [booking_url] if booking_url else []
```

### `property_name`
**Extraction priority:**
1. `enriched.property_name` (from Instantly)
2. `property.name` (from webhook)

### `tourist_license`
From `property.touristLicense` in the webhook. Optional.

---

## 4. Booking URL Extraction (Fallback Chain)

The booking URL is crucial. The current system checks these sources in order:

| Priority | Source | Path |
|---|---|---|
| 1 | Instantly enrichment | `reply.instantly_data.enriched.booking_url` |
| 2 | Instantly top-level | `reply.instantly_data.booking_url` |
| 3 | Webhook body field | `body.bookingUrl` |
| 4 | Raw body dict | `body["bookingUrl"]` |
| 5 | Property object | `body.property.bookingUrl` or `body.property.booking_url` |
| 6 | Email body regex | Extract `booking.com/*` or `airbnb.*/*` URLs from reply text |
| 7 | Database lookup | Query `properties` table by property name for existing `booking_url` |

Booking URL is **required** - reject the lead if missing after all fallbacks.

### Email Body URL Regex Patterns

```python
import re

# booking.com
booking_pattern = r'https?://(?:www\.)?booking\.com[^\s\)]+'

# airbnb (all country TLDs)
airbnb_pattern = r'https?://(?:www\.)?(?:airbnb\.(?:com|nl|de|fr|es|it|pl|at|ch|be|dk|se|no|fi|ie|pt|cz|hu|ro|gr|bg|hr|si|sk|lt|lv|ee|lu|mt|cy)|airbnb)[^\s\)]+'

# Clean trailing punctuation
url = re.sub(r'[.,;:!?]+$', '', url)
```

### Database Lookup Fallback

If no URL found from webhook data, query the `properties` table (same Booking 10x Helper Supabase project) by property name:

```python
_fix_headers(client, SUPABASE_KEY)
response = client.table("properties").select(
    "booking_url, property_name"
).ilike(
    "property_name", f"%{property_name}%"
).not_.is_(
    "booking_url", "null"
).neq(
    "booking_url", ""
).limit(1).execute()
```

---

## 5. Webhook Payload Structure

The incoming webhook has this shape:

```json
{
  "body": {
    "actionType": "handle-lead",
    "organizationId": "org-id",
    "replyId": "reply-id",
    "bookingUrl": "https://...",
    "reply": {
      "lead_email": "hotel@example.com",
      "lead_name": "Hotel Manager",
      "subject": "Re: Partnership",
      "body": "<html>...</html>",
      "instantly_data": {
        "booking_url": "https://...",
        "enriched": {
          "country": "Spain",
          "booking_url": "https://booking.com/hotel/...",
          "property_name": "Hotel Example",
          "address_city_from_lead": "Barcelona",
          "phone": "+34...",
          "type_from_lead": "hotel",
          "rating": "8.5",
          "computed_score": "75"
        }
      }
    },
    "user": {
      "email": "a.hutyra@alohacamp.com",
      "hubspotOwnerId": "12345"
    },
    "property": {
      "name": "Hotel Example",
      "countryNormalized": "ES",
      "propertyClassification": "EXCLUSIVE_PLACE",
      "touristLicense": "AT-123456"
    },
    "contactInfo": {
      "name": "John Manager",
      "phone": "+34600123456"
    }
  }
}
```

### Action Type Routing
- `actionType` containing `"handle"` -> auto-assignment path (creates property_creator record)
- `actionType` containing `"sales"` -> sales/round-robin path (does NOT create property_creator record)

---

## 6. Error Handling

- Property record creation is **non-critical** - if it fails, log the error and continue with the rest of the lead processing flow.
- Booking URL and country are **required** - if missing, the entire lead processing fails with a `ValueError`.
- Wrap the insert in try/except and send error notifications but don't re-raise.

---

## 7. Complete Insert Example

```python
from supabase import create_client
from supabase.client import ClientOptions

# Setup
opts = ClientOptions(auto_refresh_token=False, persist_session=False)
client = create_client(SUPABASE_URL, SUPABASE_KEY, options=opts)

def fix_headers(client, key):
    client.postgrest.session.headers.update({
        "apikey": key,
        "Authorization": f"Bearer {key}",
    })

def create_property_record(
    property_name: str | None,
    country: str,          # raw value, will be normalized
    booking_url: str,
    classification: str | None,
    tourist_license: str | None,
    user_email: str | None,
    environment: str = "production"
):
    # Derive source
    source = "airbnb" if booking_url and "airbnb" in booking_url.lower() else "booking"

    # Normalize country
    country = normalize_country_code(country)

    # Map owner
    owner = USER_EMAIL_TO_OWNER.get(user_email, "") if user_email else ""

    # Build payload
    data = {
        "source": source,
        "country": country,
        "owner": owner,
        "group": classification or "EXCLUSIVE_PLACE",
        "environment": environment.lower(),
        "original_urls": [booking_url] if booking_url else [],
    }
    if property_name:
        data["property_name"] = property_name
    if tourist_license:
        data["tourist_license"] = tourist_license

    # Insert
    fix_headers(client, SUPABASE_KEY)
    response = client.table("property_creator").insert(data).execute()
    return response.data[0]
```
