# Triage App Extraction — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Create a new lean Triage App by surgically extracting Inbox and supporting features from aloha-response-manager into a fresh repo.

**Architecture:** New Vite + React + TypeScript repo with 6 pages (Inbox, Dashboard, Team, Sales Reps, Audit Log, Settings). The `handle-reply` edge function is refactored to: (1) POST a webhook to AlohaCRM's `/api/ingest-lead` (which creates host + deal + property), and (2) on "Handle this" only, INSERT a record into the `property_creator` table in the Booking 10x Helper Supabase project. Both integrations retry 3 times on failure, then queue and log. The Lead Flow Handler on Render is retired.

**Tech Stack:** React 18, TypeScript, Vite, Supabase (same project as current app), shadcn/ui, Tailwind CSS, React Query, @dnd-kit (Kanban), @tanstack/react-virtual

**Source repo:** `~/aloha-response-manager` (this repo — read-only reference)
**Target repo:** new repo (to be created)

---

## Phase 1: Scaffold New Project

### Task 1: Initialize the repo

**Step 1: Create new Vite project**

```bash
cd ~/
npm create vite@latest aloha-triage -- --template react-ts
cd aloha-triage
git init
```

**Step 2: Install production dependencies**

Only the packages actually used by kept pages/components. Copy from `aloha-response-manager/package.json` but omit everything unused.

```bash
npm install \
  @supabase/supabase-js \
  @tanstack/react-query \
  @tanstack/query-sync-storage-persister \
  @tanstack/react-query-persist-client \
  @tanstack/react-virtual \
  @dnd-kit/core @dnd-kit/utilities \
  @radix-ui/react-accordion @radix-ui/react-alert-dialog @radix-ui/react-avatar \
  @radix-ui/react-badge @radix-ui/react-checkbox @radix-ui/react-collapsible \
  @radix-ui/react-dialog @radix-ui/react-dropdown-menu @radix-ui/react-label \
  @radix-ui/react-popover @radix-ui/react-progress @radix-ui/react-radio-group \
  @radix-ui/react-scroll-area @radix-ui/react-select @radix-ui/react-separator \
  @radix-ui/react-slot @radix-ui/react-switch @radix-ui/react-tabs \
  @radix-ui/react-toast @radix-ui/react-toggle @radix-ui/react-tooltip \
  class-variance-authority clsx cmdk date-fns lucide-react \
  next-themes papaparse react-day-picker react-hook-form react-router-dom \
  recharts sonner tailwind-merge tailwindcss-animate zod
```

**Step 3: Install dev dependencies**

```bash
npm install -D \
  @types/node @types/papaparse \
  tailwindcss postcss autoprefixer \
  @typescript-eslint/eslint-plugin @typescript-eslint/parser \
  eslint eslint-plugin-react-hooks eslint-plugin-react-refresh
```

**Step 4: Copy config files from source repo**

```bash
cp ~/aloha-response-manager/tailwind.config.ts .
cp ~/aloha-response-manager/postcss.config.js .
cp ~/aloha-response-manager/tsconfig.json .
cp ~/aloha-response-manager/tsconfig.app.json .
cp ~/aloha-response-manager/tsconfig.node.json .
cp ~/aloha-response-manager/eslint.config.js .
cp ~/aloha-response-manager/components.json .
```

**Step 5: Copy index.html and public assets**

```bash
cp ~/aloha-response-manager/index.html .
cp -r ~/aloha-response-manager/public/ ./public/
```

**Step 6: Commit**

```bash
git add -A
git commit -m "chore: scaffold triage app with Vite + React + TypeScript"
```

---

## Phase 2: Copy Supabase Integration & Auth

### Task 2: Supabase client and types

**Step 1: Copy Supabase integration directory**

```bash
mkdir -p src/integrations/supabase
cp ~/aloha-response-manager/src/integrations/supabase/client.ts src/integrations/supabase/
cp ~/aloha-response-manager/src/integrations/supabase/types.ts src/integrations/supabase/
```

**Step 2: Copy auth context**

```bash
mkdir -p src/contexts
cp ~/aloha-response-manager/src/contexts/AuthContext.tsx src/contexts/
```

**Step 3: Copy auth components**

```bash
mkdir -p src/components/auth
cp ~/aloha-response-manager/src/components/auth/ProtectedRoute.tsx src/components/auth/
```

**Step 4: Copy auth pages**

```bash
mkdir -p src/pages
cp ~/aloha-response-manager/src/pages/Auth.tsx src/pages/
cp ~/aloha-response-manager/src/pages/AcceptInvite.tsx src/pages/
cp ~/aloha-response-manager/src/pages/NotFound.tsx src/pages/
```

**Step 5: Copy .env file**

```bash
cp ~/aloha-response-manager/.env .env
```

Add new variables to `.env`:
```
# Existing
VITE_SUPABASE_PROJECT_ID="ggrrekgtbfwcovllbovl"
VITE_SUPABASE_PUBLISHABLE_KEY="..."
VITE_SUPABASE_URL="https://ggrrekgtbfwcovllbovl.supabase.co"
```

**Step 6: Commit**

```bash
git add -A
git commit -m "feat: add Supabase integration, auth context, and auth pages"
```

---

## Phase 3: Copy UI Components & Shared Code

### Task 3: shadcn/ui components (only used ones)

**Step 1: Copy all used UI components**

```bash
mkdir -p src/components/ui
```

Copy ONLY these components (used by kept pages):

```bash
# Core UI used by Inbox, Dashboard, Team, SalesReps, AuditLog, Settings
for component in \
  accordion alert alert-dialog avatar badge button card checkbox \
  collapsible date-range-picker dialog dropdown-menu input label \
  pagination popover progress radio-group scroll-area select \
  separator sheet sidebar skeleton sonner switch table tabs \
  textarea toast toaster toggle tooltip; do
  src=~/aloha-response-manager/src/components/ui/${component}.tsx
  [ -f "$src" ] && cp "$src" src/components/ui/
done
```

**Step 2: Copy utility libs**

```bash
mkdir -p src/lib
cp ~/aloha-response-manager/src/lib/utils.ts src/lib/
cp ~/aloha-response-manager/src/lib/countryMapping.ts src/lib/
cp ~/aloha-response-manager/src/lib/dateUtils.ts src/lib/
cp ~/aloha-response-manager/src/lib/actionTypes.ts src/lib/
```

**Step 3: Copy CSS**

```bash
cp ~/aloha-response-manager/src/index.css src/
```

**Step 4: Copy shared components**

```bash
mkdir -p src/components/shared
cp ~/aloha-response-manager/src/components/shared/RefreshIndicator.tsx src/components/shared/
```

**Step 5: Copy maintenance screen**

```bash
mkdir -p src/components/maintenance
cp ~/aloha-response-manager/src/components/maintenance/MaintenanceScreen.tsx src/components/maintenance/
```

**Step 6: Commit**

```bash
git add -A
git commit -m "feat: add shadcn/ui components, utility libs, and shared components"
```

---

## Phase 4: Copy Hooks

### Task 4: Extract needed hooks

**Step 1: Copy all 11 hooks**

```bash
mkdir -p src/hooks
for hook in \
  useInboxData useInboxSearch useDashboardData \
  useSmartPolling useRetryFetch useNetworkStatus \
  useMaintenanceMode useUserRole useDebounce \
  use-toast use-mobile; do
  src=~/aloha-response-manager/src/hooks/${hook}.tsx
  [ -f "$src" ] && cp "$src" src/hooks/
  src2=~/aloha-response-manager/src/hooks/${hook}.ts
  [ -f "$src2" ] && cp "$src2" src/hooks/
done
```

**Step 2: Commit**

```bash
git add -A
git commit -m "feat: add custom hooks for inbox, dashboard, and utilities"
```

---

## Phase 5: Copy Layout

### Task 5: Layout components (simplified sidebar)

**Step 1: Copy layout files**

```bash
mkdir -p src/components/layout
cp ~/aloha-response-manager/src/components/layout/AppLayout.tsx src/components/layout/
cp ~/aloha-response-manager/src/components/layout/Header.tsx src/components/layout/
cp ~/aloha-response-manager/src/components/layout/AppSidebar.tsx src/components/layout/
```

**Step 2: Simplify AppSidebar.tsx — remove 7 dropped menu items**

Edit `src/components/layout/AppSidebar.tsx`. Remove these menu entries from the `menuItems` array:

- `{ title: "Lead Candidates", ... }`
- `{ title: "Handled Leads", ... }`
- `{ title: "Properties", ... }`
- `{ title: "Sales Funnel", ... }`
- `{ title: "Sending Accounts", ... }`
- `{ title: "Webhook Errors", ... }`
- `{ title: "Quality Check", ... }`

Keep only 6 items:
1. Dashboard (`/dashboard`)
2. Inbox (`/`)
3. Team (`/team`)
4. Sales Reps (`/sales-reps`)
5. Audit Log (`/audit-log`)
6. Settings (`/settings`)

Also remove unused icon imports (FileCheck2, Table2, Building2, TrendingUp, Mail, AlertTriangle, ClipboardCheck).

**Step 3: Verify build compiles the sidebar**

```bash
npm run build 2>&1 | head -20
```

**Step 4: Commit**

```bash
git add -A
git commit -m "feat: add simplified layout with 6-item sidebar"
```

---

## Phase 6: Copy Pages

### Task 6: Inbox page and all inbox components

**Step 1: Copy inbox page**

```bash
cp ~/aloha-response-manager/src/pages/Inbox.tsx src/pages/
```

**Step 2: Copy all inbox components**

```bash
mkdir -p src/components/inbox/kanban
mkdir -p src/components/inbox/reply-detail

# Main inbox components
for comp in \
  ReplyCard ReplyDetailPanel RejectPropertyDialog PropertyInfo \
  PropertyLinkCard BlocklistDialog BulkReEnrichDialog \
  SyncStatusIndicator SyncJobStatus EditContactDialog \
  PropertyGroupDialog InboxFilters CrushedCatAnimation; do
  src=~/aloha-response-manager/src/components/inbox/${comp}.tsx
  [ -f "$src" ] && cp "$src" src/components/inbox/
done

# Kanban components
for comp in KanbanBoard KanbanColumn KanbanCard KanbanCardDialog; do
  src=~/aloha-response-manager/src/components/inbox/kanban/${comp}.tsx
  [ -f "$src" ] && cp "$src" src/components/inbox/kanban/
done

# Reply detail subcomponents
for comp in PropertyInfoSection ActionsSection ContactInfoSection; do
  src=~/aloha-response-manager/src/components/inbox/reply-detail/${comp}.tsx
  [ -f "$src" ] && cp "$src" src/components/inbox/reply-detail/
done
```

**Step 3: Copy notification sounds**

```bash
mkdir -p src/assets
cp ~/aloha-response-manager/src/assets/notification-sound.mp3 src/assets/
cp ~/aloha-response-manager/src/assets/eagle-notification.mp3 src/assets/
```

**Step 4: Commit**

```bash
git add -A
git commit -m "feat: add Inbox page with all components and Kanban board"
```

### Task 7: Dashboard page and components

**Step 1: Copy dashboard page and components**

```bash
cp ~/aloha-response-manager/src/pages/Dashboard.tsx src/pages/

mkdir -p src/components/dashboard
for comp in \
  AnalyticsCharts JSSAnalytics RejectionsByCountry \
  StatisticDetailDialog WeeklyRejectionRateChart; do
  src=~/aloha-response-manager/src/components/dashboard/${comp}.tsx
  [ -f "$src" ] && cp "$src" src/components/dashboard/
done
```

**Step 2: Commit**

```bash
git add -A
git commit -m "feat: add Dashboard page with analytics charts"
```

### Task 8: Remaining pages (Team, SalesReps, AuditLog)

**Step 1: Copy pages**

```bash
cp ~/aloha-response-manager/src/pages/Team.tsx src/pages/
cp ~/aloha-response-manager/src/pages/SalesReps.tsx src/pages/
cp ~/aloha-response-manager/src/pages/AuditLog.tsx src/pages/
```

**Step 2: Commit**

```bash
git add -A
git commit -m "feat: add Team, Sales Reps, and Audit Log pages"
```

### Task 9: Simplify Settings page

**Step 1: Copy Settings page and kept tabs**

```bash
cp ~/aloha-response-manager/src/pages/Settings.tsx src/pages/

mkdir -p src/components/settings
cp ~/aloha-response-manager/src/components/settings/OrganizationTab.tsx src/components/settings/
cp ~/aloha-response-manager/src/components/settings/APIKeysTab.tsx src/components/settings/
```

Do NOT copy: `WebhookTab.tsx`, `SupplementaryLeadDataTab.tsx`, `CSVImportTab.tsx`, `supplementary-leads/`

**Step 2: Edit Settings.tsx — remove dropped tabs**

Remove these imports from `src/pages/Settings.tsx`:
```typescript
// DELETE these lines:
import { CSVImportTab } from "@/components/settings/CSVImportTab";
import { WebhookTab } from "@/components/settings/WebhookTab";
import { SupplementaryLeadDataTab } from "@/components/settings/SupplementaryLeadDataTab";
```

Remove the corresponding `<TabsTrigger>` and `<TabsContent>` blocks for:
- "csv-import"
- "webhook"
- "supplementary"

Keep only tabs: "organization", "api-keys", "team" (if it exists as a tab)

**Step 3: Verify Settings renders without errors**

```bash
npm run build 2>&1 | grep -i error
```

**Step 4: Commit**

```bash
git add -A
git commit -m "feat: add simplified Settings page (org + API keys only)"
```

---

## Phase 7: Set Up Routing

### Task 10: Create App.tsx with 6 routes

**Step 1: Create `src/App.tsx`**

Reference `~/aloha-response-manager/src/App.tsx` but include only 6 routes + auth.

```typescript
import { Suspense, lazy, useEffect, useState } from "react";
import { QueryClient } from "@tanstack/react-query";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { createSyncStoragePersister } from "@tanstack/query-sync-storage-persister";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { AuthProvider } from "@/contexts/AuthContext";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { MaintenanceScreen } from "@/components/maintenance/MaintenanceScreen";
import { useMaintenanceMode } from "@/hooks/useMaintenanceMode";
import { useUserRole } from "@/hooks/useUserRole";

// Lazy load pages
const Inbox = lazy(() => import("./pages/Inbox"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Team = lazy(() => import("./pages/Team"));
const SalesReps = lazy(() => import("./pages/SalesReps"));
const AuditLog = lazy(() => import("./pages/AuditLog"));
const Settings = lazy(() => import("./pages/Settings"));
const Auth = lazy(() => import("./pages/Auth"));
const AcceptInvite = lazy(() => import("./pages/AcceptInvite"));
const NotFound = lazy(() => import("./pages/NotFound"));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 2,
      gcTime: 1000 * 60 * 30,
    },
  },
});

const persister = createSyncStoragePersister({
  storage: window.localStorage,
});

function AppRoutes() {
  const { isMaintenanceMode, isLoading: maintenanceLoading } = useMaintenanceMode();
  const { isAdmin } = useUserRole();

  if (maintenanceLoading) return null;
  if (isMaintenanceMode && !isAdmin) return <MaintenanceScreen />;

  return (
    <Suspense fallback={<div className="flex items-center justify-center h-screen">Loading...</div>}>
      <Routes>
        {/* Protected routes */}
        <Route path="/" element={<ProtectedRoute><Inbox /></ProtectedRoute>} />
        <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
        <Route path="/team" element={<ProtectedRoute><Team /></ProtectedRoute>} />
        <Route path="/sales-reps" element={<ProtectedRoute><SalesReps /></ProtectedRoute>} />
        <Route path="/audit-log" element={<ProtectedRoute><AuditLog /></ProtectedRoute>} />
        <Route path="/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />

        {/* Public routes */}
        <Route path="/auth" element={<Auth />} />
        <Route path="/accept-invite" element={<AcceptInvite />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}

function App() {
  return (
    <PersistQueryClientProvider client={queryClient} persistOptions={{ persister }}>
      <AuthProvider>
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </TooltipProvider>
      </AuthProvider>
    </PersistQueryClientProvider>
  );
}

export default App;
```

**Step 2: Verify build**

```bash
npm run build
```

**Step 3: Commit**

```bash
git add -A
git commit -m "feat: add App.tsx with 6 protected routes + auth"
```

---

## Phase 8: Copy Edge Functions (Unchanged)

### Task 11: Copy kept edge functions

**Step 1: Copy Supabase config**

```bash
mkdir -p supabase
cp ~/aloha-response-manager/supabase/config.toml supabase/
```

Edit `supabase/config.toml` — remove function entries for dropped functions.

**Step 2: Copy kept edge functions**

```bash
mkdir -p supabase/functions

for fn in \
  handle-reply \
  sync-instantly-replies \
  fetch-instantly-campaigns \
  enrich-reply-data \
  extract-contact-info \
  classify-property-type \
  translate-to-english \
  send-team-invitation \
  process-sync-jobs \
  bulk-re-enrich-replies \
  add-to-blocklist; do
  src=~/aloha-response-manager/supabase/functions/${fn}
  [ -d "$src" ] && cp -r "$src" supabase/functions/
done
```

Do NOT copy: `send-lead-flow-webhook`, `resend-lead-flow-webhooks`, `resend-single-webhook`, `repair-broken-replies`, `accept-lead-candidate`, `enrich-lead-candidates`, `check-hubspot-duplicate`, `backfill-*`, `cleanup-junk-properties`, `sales-assignment-callback`, `bulk-update-hubspot-phones`, `delete-untracked-replies`, `import-csv-tracking`, `fetch-instantly-sending-accounts`

**Step 3: Commit**

```bash
git add -A
git commit -m "feat: add kept edge functions (11 of 33)"
```

---

## Phase 9: Refactor handle-reply (Core Change)

### Task 12: Update action types

**Step 1: Edit `src/lib/actionTypes.ts`**

Replace webhook-related constants with CRM-related ones:

```typescript
// REMOVE these:
export const LEAD_FLOW_WEBHOOK_SENT = 'lead_flow_webhook_sent';
export const LEAD_FLOW_WEBHOOK_FAILED = 'lead_flow_webhook_failed';
export const LEAD_FLOW_WEBHOOK_RESENT = 'lead_flow_webhook_resent';

// ADD these:
export const LEAD_SENT_TO_CRM = 'lead_sent_to_crm';
export const CRM_WEBHOOK_FAILED = 'crm_webhook_failed';
export const PROPERTY_CREATION_SENT = 'property_creation_sent';
export const PROPERTY_CREATION_FAILED = 'property_creation_failed';
```

**Step 2: Commit**

```bash
git add src/lib/actionTypes.ts
git commit -m "feat: update action types for CRM integration"
```

### Task 13: Refactor handle-reply edge function

This is the most critical change. The current function sends a webhook to the Lead Flow Handler. The new version does two things:

1. **Both actions** ("handle_this" and "sent_to_sales"): POST webhook to AlohaCRM `/api/ingest-lead`
2. **"handle_this" only**: INSERT into `property_creator` table in Booking 10x Helper Supabase project

Both integrations retry up to 3 times on failure. If all retries fail, log the failure to `action_logs` for manual review.

**Step 1: Read current `supabase/functions/handle-reply/index.ts`**

Understand the structure — the webhook logic starts around line 479 and runs to ~810.

**Step 2: Add retry helper at the top of the file**

```typescript
// Retry helper: retries fn up to maxRetries times with exponential backoff
async function withRetry<T>(
  fn: () => Promise<T>,
  maxRetries: number = 3,
  baseDelayMs: number = 500
): Promise<T> {
  let lastError: Error | unknown;
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt < maxRetries) {
        const delay = baseDelayMs * Math.pow(2, attempt - 1);
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  }
  throw lastError;
}
```

**Step 3: Replace the webhook section**

In `supabase/functions/handle-reply/index.ts`, find the block that builds the webhook payload and sends it to `LEAD_FLOW_WEBHOOK_URL`. Replace it with:

```typescript
// ===== CRM + PROPERTY CREATOR INTEGRATION (replaces Lead Flow webhook) =====

const ALOHA_CRM_WEBHOOK_URL = Deno.env.get("ALOHA_CRM_WEBHOOK_URL");
const ALOHA_CRM_WEBHOOK_SECRET = Deno.env.get("ALOHA_CRM_WEBHOOK_SECRET");
const BOOKING10X_HELPER_SUPABASE_URL = Deno.env.get("BOOKING10X_HELPER_SUPABASE_URL");
const BOOKING10X_HELPER_SUPABASE_KEY = Deno.env.get("BOOKING10X_HELPER_SUPABASE_KEY");

// --- 1. Send lead to AlohaCRM (both handle_this and sent_to_sales) ---

const crmPayload = {
  source: "triage_app",
  action_type: actionType, // 'handle_this' or 'sent_to_sales'
  // Only include assigned_sales_email for "handle_this"
  ...(actionType === 'handle_this' && userProfile?.email
    ? { assigned_sales_email: userProfile.email }
    : {}),
  host: {
    email: freshReply.lead_email,
    first_name: enrichedData?.contact_name?.split(' ')[0] || freshReply.extracted_contact_name?.split(' ')[0] || null,
    last_name: enrichedData?.contact_name?.split(' ').slice(1).join(' ') || freshReply.extracted_contact_name?.split(' ').slice(1).join(' ') || null,
    phone: freshReply.corrected_contact_phone || enrichedData?.phone || null,
    company_name: freshReply.company_name || enrichedData?.company || null,
    country: countryCode,
    language: null,
  },
  property: {
    name: propertyName,
    country: countryCode,
    city: enrichedData?.city || linkedProperty?.city || null,
    property_type: enrichedData?.type_from_lead || linkedProperty?.property_type || null,
    platform_links: bookingUrl ? { booking: bookingUrl } : {},
    latitude: linkedProperty?.latitude || null,
    longitude: linkedProperty?.longitude || null,
  },
  reply_context: {
    reply_id: replyId,
    campaign_name: freshReply.campaign_name || null,
    is_top_property: freshReply.is_top_property || false,
  },
};

try {
  await withRetry(async () => {
    const crmHeaders: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (ALOHA_CRM_WEBHOOK_SECRET) {
      crmHeaders["X-Webhook-Secret"] = ALOHA_CRM_WEBHOOK_SECRET;
    }

    const crmResponse = await fetch(ALOHA_CRM_WEBHOOK_URL!, {
      method: "POST",
      headers: crmHeaders,
      body: JSON.stringify(crmPayload),
    });

    if (!crmResponse.ok) {
      const errorText = await crmResponse.text();
      throw new Error(`CRM responded ${crmResponse.status}: ${errorText}`);
    }
  }, 3);

  // Success after retries
  await supabaseClient.from("action_logs").insert({
    organization_id: organizationId,
    reply_id: replyId,
    action_type: "lead_sent_to_crm",
    performed_by: userId,
    additional_data: { payload: crmPayload },
  });
} catch (crmError) {
  // All 3 retries failed — queue and log
  console.error("CRM webhook failed after 3 retries:", crmError);
  await supabaseClient.from("action_logs").insert({
    organization_id: organizationId,
    reply_id: replyId,
    action_type: "crm_webhook_failed",
    performed_by: userId,
    additional_data: {
      error: String(crmError),
      payload: crmPayload,
      retries_exhausted: true,
    },
  });
}

// --- 2. Insert into property_creator (handle_this ONLY) ---
// Per AddingtoPC.md: actionType containing "handle" → create property_creator record
// actionType containing "sales" → do NOT create property_creator record

if (actionType === 'handle_this' && bookingUrl && countryCode) {
  // Owner mapping (from user email)
  const USER_EMAIL_TO_OWNER: Record<string, string> = {
    "a.hutyra@alohacamp.com": "Ania Hutyra",
    "a.wolniak@alohacamp.com": "Aneta Wolniak",
    // Add new team members here
  };

  // Derive source from URL
  const source = bookingUrl.toLowerCase().includes("airbnb") ? "airbnb" : "booking";

  const propertyCreatorPayload = {
    source,
    country: countryCode,
    owner: USER_EMAIL_TO_OWNER[userProfile?.email || ""] || "",
    group: enrichedData?.property_classification || "EXCLUSIVE_PLACE",
    environment: "production",
    original_urls: [bookingUrl],
    property_name: enrichedData?.property_name || propertyName || null,
    tourist_license: enrichedData?.tourist_license || null,
  };

  try {
    await withRetry(async () => {
      // Create a separate Supabase client for Booking 10x Helper project
      const { createClient } = await import("https://esm.sh/@supabase/supabase-js@2");
      const booking10xClient = createClient(
        BOOKING10X_HELPER_SUPABASE_URL!,
        BOOKING10X_HELPER_SUPABASE_KEY!
      );

      const { data, error } = await booking10xClient
        .from("property_creator")
        .insert(propertyCreatorPayload)
        .select()
        .single();

      if (error) {
        throw new Error(`property_creator insert failed: ${error.message}`);
      }
      return data;
    }, 3);

    // Success
    await supabaseClient.from("action_logs").insert({
      organization_id: organizationId,
      reply_id: replyId,
      action_type: "property_creation_sent",
      performed_by: userId,
      additional_data: { payload: propertyCreatorPayload },
    });
  } catch (pcError) {
    // All 3 retries failed — log failure (non-critical, don't block the reply flow)
    console.error("Property creator insert failed after 3 retries:", pcError);
    await supabaseClient.from("action_logs").insert({
      organization_id: organizationId,
      reply_id: replyId,
      action_type: "property_creation_failed",
      performed_by: userId,
      additional_data: {
        error: String(pcError),
        payload: propertyCreatorPayload,
        retries_exhausted: true,
      },
    });
  }
}

// ===== END CRM + PROPERTY CREATOR INTEGRATION =====
```

**Step 4: Remove old webhook references**

In the same file, remove:
- Any reference to `LEAD_FLOW_WEBHOOK_URL` or `LEAD_FLOW_WEBHOOK_SECRET`
- The old `webhookPayload` builder
- Old action types: `lead_flow_webhook_sent`, `lead_flow_webhook_failed`, `lead_flow_webhook_blocked`, `lead_flow_webhook_skipped`
- The round robin sales assignment logic (AlohaCRM handles this for `sent_to_sales`)

**Step 5: Keep these parts untouched**
- JWT validation
- Action-to-status mapping
- Reply status updates
- Property linking logic
- On-demand enrichment
- Country code normalization
- Booking URL derivation

**Step 6: Verify the function deploys**

```bash
supabase functions deploy handle-reply --no-verify-jwt=false
```

**Step 7: Commit**

```bash
git add supabase/functions/handle-reply/
git commit -m "feat: refactor handle-reply — CRM webhook + property_creator insert with 3x retry"
```

---

## Phase 10: Frontend Cleanup

### Task 14: Remove webhook references from Inbox UI

**Step 1: Edit `src/components/inbox/ReplyDetailPanel.tsx`**

Find and update toast messages:
- Replace "Webhook sent" → "Lead sent to CRM"
- Replace "Webhook failed" → "CRM sync failed"
- Replace "webhook skipped" → "CRM sync skipped"
- Remove any "Resend webhook" buttons or links to `/webhook-errors`

**Step 2: Edit `src/components/inbox/kanban/KanbanCardDialog.tsx`**

Same toast/message updates as above.

**Step 3: Verify build**

```bash
npm run build
```

**Step 4: Commit**

```bash
git add -A
git commit -m "feat: update Inbox UI with CRM-related messages (replacing webhook references)"
```

---

## Phase 11: Database Migration

### Task 15: Create migration for new action types

**Step 1: Create migration file**

```sql
-- Migration: add CRM-related action types and update existing references
-- File: supabase/migrations/YYYYMMDDHHMMSS_add_crm_action_types.sql

-- Update any existing action_logs that reference old webhook types
-- (This is for the transition period while both apps might be running)
UPDATE action_logs SET action_type = 'lead_sent_to_crm'
  WHERE action_type = 'lead_flow_webhook_sent';
UPDATE action_logs SET action_type = 'crm_webhook_failed'
  WHERE action_type IN ('lead_flow_webhook_failed', 'lead_flow_webhook_blocked');
UPDATE action_logs SET action_type = 'lead_sent_to_crm'
  WHERE action_type = 'lead_flow_webhook_resent';

-- No enum constraint exists on action_type (it's a text column), so no ALTER needed
```

**Step 2: Apply migration**

```bash
supabase db push
```

**Step 3: Commit**

```bash
git add supabase/migrations/
git commit -m "feat: add migration to rename webhook action types to CRM types"
```

---

## Phase 12: Environment Configuration

### Task 16: Configure edge function secrets

**Step 1: Set new secrets in Supabase**

```bash
supabase secrets set ALOHA_CRM_WEBHOOK_URL="https://your-crm-app.onrender.com/api/ingest-lead"
supabase secrets set ALOHA_CRM_WEBHOOK_SECRET="generate-a-random-token-here"
supabase secrets set BOOKING10X_HELPER_SUPABASE_URL="https://vwpklikxbrlexqjukgbx.supabase.co"
supabase secrets set BOOKING10X_HELPER_SUPABASE_KEY="your-booking10x-service-role-key"
```

> **Note on ALOHA_CRM_WEBHOOK_SECRET:** This is a shared token that the triage app sends in the `X-Webhook-Secret` header. AlohaCRM's `/api/ingest-lead` endpoint checks this header to verify the request is legitimate. Generate with: `openssl rand -hex 32`

**Step 2: Remove old secrets (after confirming old app is no longer needed)**

```bash
supabase secrets unset LEAD_FLOW_WEBHOOK_URL
supabase secrets unset LEAD_FLOW_WEBHOOK_SECRET
```

**Step 3: Document in README**

Create a short `README.md` noting the required environment variables:

```markdown
# Aloha Triage App

Inbox triage tool for Aloha email replies.

## Environment Variables

### Client-side (.env)
- `VITE_SUPABASE_URL` — Supabase project URL (Response Manager project)
- `VITE_SUPABASE_PUBLISHABLE_KEY` — Supabase anon key

### Edge Function Secrets (supabase secrets)
- `ALOHA_CRM_WEBHOOK_URL` — AlohaCRM `/api/ingest-lead` endpoint
- `ALOHA_CRM_WEBHOOK_SECRET` — Shared auth token (sent as X-Webhook-Secret header)
- `BOOKING10X_HELPER_SUPABASE_URL` — Booking 10x Helper Supabase URL
- `BOOKING10X_HELPER_SUPABASE_KEY` — Booking 10x Helper service role key
- `INSTANTLY_API_KEY` — Instantly.ai API key for reply sync
```

**Step 4: Commit**

```bash
git add -A
git commit -m "docs: add README with environment variable documentation"
```

---

## Phase 13: Build Verification

### Task 17: Full build and smoke test

**Step 1: Clean install and build**

```bash
rm -rf node_modules
npm install
npm run build
```

Fix any TypeScript errors. Common issues to expect:
- Missing imports from dropped components (grep for imports referencing dropped pages)
- Unused imports in copied files (Settings importing dropped tabs)
- Type references to dropped features

**Step 2: Run dev server and verify**

```bash
npm run dev
```

Manually verify:
- [ ] Auth page loads and login works
- [ ] Inbox page loads with replies
- [ ] Kanban board renders
- [ ] Reply detail panel opens
- [ ] "Handle this" action works (check action_logs for `lead_sent_to_crm`)
- [ ] Dashboard loads with charts
- [ ] Team page loads
- [ ] Sales Reps page loads
- [ ] Audit Log page loads
- [ ] Settings page loads (only org + API keys tabs)
- [ ] Sidebar has exactly 6 items
- [ ] No console errors referencing dropped features

**Step 3: Commit any fixes**

```bash
git add -A
git commit -m "fix: resolve build errors from extraction"
```

---

## Phase 14: Deploy

### Task 18: Deploy to Render

**Step 1: Create Render web service**

Connect the new repo to Render. Configure:
- Build command: `npm install && npm run build`
- Start command: `npx serve dist` (or configure for SPA)
- Environment: Node

**Step 2: Set environment variables in Render dashboard**

Add all `VITE_*` variables.

**Step 3: Deploy and verify**

Run through the same smoke test checklist from Task 17.

**Step 4: Tag the release**

```bash
git tag v1.0.0
git push origin main --tags
```

---

## Summary: Files in New Repo

```
aloha-triage/
├── src/
│   ├── components/
│   │   ├── ui/           (25-30 used shadcn components)
│   │   ├── inbox/        (15+ components + kanban/ + reply-detail/)
│   │   ├── dashboard/    (5 chart/analytics components)
│   │   ├── settings/     (2 tab components: Org, APIKeys)
│   │   ├── layout/       (AppLayout, AppSidebar, Header)
│   │   ├── auth/         (ProtectedRoute)
│   │   ├── shared/       (RefreshIndicator)
│   │   └── maintenance/  (MaintenanceScreen)
│   ├── pages/            (6 + Auth + AcceptInvite + NotFound)
│   ├── hooks/            (11 hooks)
│   ├── contexts/         (AuthContext)
│   ├── lib/              (utils, countryMapping, dateUtils, actionTypes)
│   ├── integrations/     (supabase client + types)
│   ├── assets/           (notification sounds)
│   ├── App.tsx
│   └── index.css
├── supabase/
│   ├── functions/        (11 edge functions)
│   ├── migrations/       (new CRM action types migration)
│   └── config.toml
├── .env
├── package.json
├── tsconfig.json
├── vite.config.ts
├── tailwind.config.ts
└── README.md
```

## What's NOT in the new repo

**Pages:** LeadCandidates, HandledLeads, Properties, Funnel, SendingAccounts, WebhookErrors, QualityCheck, SalesProspects

**Edge functions:** send-lead-flow-webhook, resend-lead-flow-webhooks, resend-single-webhook, repair-broken-replies, accept-lead-candidate, enrich-lead-candidates, check-hubspot-duplicate, backfill-*, cleanup-junk-properties, sales-assignment-callback, bulk-update-hubspot-phones, delete-untracked-replies, import-csv-tracking, fetch-instantly-sending-accounts

**Hooks:** useLeadCandidates, useHandledLeads, useQualityCheckData, useFunnelData, useSupplementaryLeadData, useAddManualLead, useUpdateHandledLead

**Components:** All lead-candidates/, handled-leads/, funnel/, prospects/, settings/WebhookTab, settings/SupplementaryLeadDataTab, settings/CSVImportTab

---

## Open Items (Before Starting)

- [ ] **AlohaCRM endpoint**: Build `/api/ingest-lead` — see spec at `docs/specs/alohacrm-ingest-lead.md`
- [ ] **Booking 10x Helper key**: Obtain the service role key for `vwpklikxbrlexqjukgbx` Supabase project
- [ ] **CRM webhook secret**: Generate with `openssl rand -hex 32` and configure on both sides
- [x] ~~**Error handling**~~: Retry 3 times with exponential backoff, then log failure to `action_logs`
