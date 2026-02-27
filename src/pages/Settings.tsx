import { useState, useEffect } from "react";
import { AppLayout } from "@/components/layout/AppLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Loader2, CheckCircle2, RefreshCw, AlertTriangle, Wrench, Search } from "lucide-react";
import { CSVImportTab } from "@/components/settings/CSVImportTab";
import { OrganizationTab } from "@/components/settings/OrganizationTab";
import { APIKeysTab } from "@/components/settings/APIKeysTab";
import { WebhookTab } from "@/components/settings/WebhookTab";
import { SupplementaryLeadDataTab } from "@/components/settings/SupplementaryLeadDataTab";
import type { User } from "@supabase/supabase-js";

interface Campaign {
  id: string;
  instantly_campaign_id: string;
  campaign_name: string;
  is_tracked: boolean;
}

const Settings = () => {
  const [user, setUser] = useState<User | null>(null);
  const [forwardingEmail, setForwardingEmail] = useState("");
  const [organizationId, setOrganizationId] = useState<string | null>(null);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [rejectionTemplates, setRejectionTemplates] = useState({
    pl: { subject: "", body: "" },
    de: { subject: "", body: "" },
    es: { subject: "", body: "" }
  });
  const [enableRejectionEmails, setEnableRejectionEmails] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [maintenanceEnabled, setMaintenanceEnabled] = useState(false);
  const [maintenanceMessage, setMaintenanceMessage] = useState('');
  
  // Repair Tools state
  const [searchQuery, setSearchQuery] = useState('');
  const [brokenReplies, setBrokenReplies] = useState<any[]>([]);
  const [selectedReplies, setSelectedReplies] = useState<Set<string>>(new Set());
  const [loadingBroken, setLoadingBroken] = useState(false);
  const [repairing, setRepairing] = useState(false);
  const [repairResults, setRepairResults] = useState<any>(null);
  
  // Property Backfill state
  const [cleaningProperties, setCleaningProperties] = useState(false);
  const [backfilling, setBackfilling] = useState(false);
  const [cleanupResults, setCleanupResults] = useState<any>(null);
  const [backfillResults, setBackfillResults] = useState<any>(null);
  const [backfillProgress, setBackfillProgress] = useState<{
    processed: number;
    matched: number;
    unmatched: number;
    remaining: number;
    total: number;
  } | null>(null);
  const [autoBackfilling, setAutoBackfilling] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
      if (session?.user) {
        loadUserData(session.user.id);
        checkAdminStatus(session.user.id);
        loadMaintenanceSettings();
      }
    });
  }, []);

  const checkAdminStatus = async (userId: string) => {
    const { data } = await supabase
      .from('user_roles' as any)
      .select('role')
      .eq('user_id', userId)
      .eq('role', 'admin');
    
    setIsAdmin(data && data.length > 0);
  };

  const loadMaintenanceSettings = async () => {
    try {
      const result = await supabase
        .from('system_settings' as any)
        .select('value')
        .eq('key', 'maintenance_mode')
        .single();
      
      if (result.data) {
        setMaintenanceEnabled((result.data as any).value.enabled);
        setMaintenanceMessage((result.data as any).value.message);
      }
    } catch (_error) {
      // Table doesn't exist yet, use defaults
    }
  };

  const toggleMaintenanceMode = async () => {
    try {
      const { error } = await supabase
        .from('system_settings' as any)
        .update({
          value: {
            enabled: !maintenanceEnabled,
            message: maintenanceMessage
          },
          updated_by: user?.id
        })
        .eq('key', 'maintenance_mode');
      
      if (error) throw error;
      
      setMaintenanceEnabled(!maintenanceEnabled);
      toast.success(`Maintenance mode ${!maintenanceEnabled ? 'enabled' : 'disabled'}`);
    } catch (error) {
      toast.error('Failed to toggle maintenance mode');
    }
  };

  const loadUserData = async (userId: string) => {
    try {
      // Get user profile
      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("organization_id, forwarding_email, email")
        .eq("id", userId)
        .single();

      if (profileError) throw profileError;

      setOrganizationId(profile.organization_id);
      setForwardingEmail(profile.forwarding_email || profile.email || "");

      // Load rejection templates if org exists
      if (profile.organization_id) {
        loadRejectionTemplates(profile.organization_id);
      }

      // Get organization data if it exists - create if not
      if (!profile.organization_id) {
        const { data: newOrg, error: orgError } = await supabase
          .from("organizations")
          .insert({ name: user?.email?.split("@")[0] + "'s Organization" })
          .select()
          .single();

        if (orgError) {
          console.error('Error creating organization:', orgError);
        } else {
          // Update profile with new organization
          await supabase
            .from("profiles")
            .update({ organization_id: newOrg.id })
            .eq("id", userId);
          
          setOrganizationId(newOrg.id);
          loadCampaigns(newOrg.id);
          loadRejectionTemplates(newOrg.id);
        }
      } else {
        loadCampaigns(profile.organization_id);
      }
    } catch (error) {
      console.error("Error loading user data:", error);
    }
  };

  const loadCampaigns = async (orgId: string) => {
    try {
      const { data, error } = await supabase
        .from("campaigns")
        .select("*")
        .eq("organization_id", orgId)
        .order("campaign_name");

      if (error) throw error;
      setCampaigns(data || []);
    } catch (error) {
      console.error("Error loading campaigns:", error);
    }
  };

  const loadRejectionTemplates = async (orgId: string) => {
    try {
      const { data: org, error } = await supabase
        .rpc('get_organization_safe_data', { _org_id: orgId });

      if (error) throw error;

      const settings = (org?.[0]?.settings as any) || {};
      const templates = settings.rejection_templates || {};
      const enableEmails = settings.enable_rejection_emails ?? false;
      
      setRejectionTemplates({
        pl: templates.pl || { subject: "", body: "" },
        de: templates.de || { subject: "", body: "" },
        es: templates.es || { subject: "", body: "" }
      });
      setEnableRejectionEmails(enableEmails);
    } catch (error) {
      console.error("Error loading rejection templates:", error);
    }
  };

  // Repair Tools Functions
  const findBrokenReplies = async () => {
    if (!organizationId) return;

    setLoadingBroken(true);
    try {
      let query = supabase
        .from('replies')
        .select('*')
        .eq('organization_id', organizationId)
        .in('status', ['sent_to_sales', 'rejected', 'skipped', 'autoresponder', 'converted'])
        .is('assigned_at', null)
        .order('email_timestamp', { ascending: false })
        .limit(100);

      if (searchQuery) {
        query = query.or(`lead_email.ilike.%${searchQuery}%,lead_name.ilike.%${searchQuery}%`);
      }

      const { data, error } = await query;

      if (error) throw error;

      setBrokenReplies(data || []);
      setSelectedReplies(new Set());
      setRepairResults(null);
      toast.success(`Found ${data?.length || 0} broken replies`);
    } catch (error: any) {
      toast.error('Error finding broken replies: ' + error.message);
      console.error("Error finding broken replies:", error);
    } finally {
      setLoadingBroken(false);
    }
  };

  const toggleReplySelection = (replyId: string) => {
    const newSelection = new Set(selectedReplies);
    if (newSelection.has(replyId)) {
      newSelection.delete(replyId);
    } else {
      newSelection.add(replyId);
    }
    setSelectedReplies(newSelection);
  };

  const toggleAllReplies = () => {
    if (selectedReplies.size === brokenReplies.length) {
      setSelectedReplies(new Set());
    } else {
      setSelectedReplies(new Set(brokenReplies.map(r => r.id)));
    }
  };

  const repairSelectedReplies = async (dryRun: boolean = false) => {
    if (selectedReplies.size === 0) {
      toast.error('Please select replies to repair');
      return;
    }

    setRepairing(true);
    setRepairResults(null);

    try {
      const { data, error } = await supabase.functions.invoke('repair-broken-replies', {
        headers: {
          Authorization: `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
        },
        body: {
          replyIds: Array.from(selectedReplies),
          dryRun,
        },
      });

      if (error) throw error;

      setRepairResults(data);
      
      if (!dryRun) {
        toast.success(`Repaired ${data.successful} out of ${data.total} replies`);
        // Refresh the broken replies list
        findBrokenReplies();
      } else {
        toast.success(`Dry run complete: ${data.successful} replies can be repaired`);
      }
    } catch (error: any) {
      toast.error('Error repairing replies: ' + error.message);
      console.error("Error repairing replies:", error);
    } finally {
      setRepairing(false);
    }
  };

  const handleCleanupJunkProperties = async () => {
    setCleaningProperties(true);
    setCleanupResults(null);
    
    try {
      const { data, error } = await supabase.functions.invoke('cleanup-junk-properties', {
        body: {}
      });

      if (error) throw error;

      setCleanupResults(data);
      toast.success(`Cleaned up ${data.deleted} junk properties, unlinked ${data.unlinked} replies`);
    } catch (error: any) {
      console.error('Error cleaning up junk properties:', error);
      toast.error('Failed to cleanup junk properties: ' + error.message);
    } finally {
      setCleaningProperties(false);
    }
  };

  const handleBackfillPropertyLookup = async (offset: number = 0) => {
    setBackfilling(true);
    if (offset === 0) {
      setBackfillResults(null);
      setBackfillProgress(null);
    }
    
    try {
      const { data, error } = await supabase.functions.invoke('backfill-property-lookup', {
        body: {
          batchSize: 100,
          offset
        }
      });

      if (error) throw error;

      // Update cumulative results
      setBackfillResults((prev: any) => ({
        matched: (prev?.matched || 0) + data.matched,
        unmatched: (prev?.unmatched || 0) + data.unmatched,
        processed: (prev?.processed || 0) + data.processed,
        total: data.total
      }));

      // Update progress
      setBackfillProgress({
        processed: data.processed,
        matched: data.matched,
        unmatched: data.unmatched,
        remaining: data.remaining,
        total: data.total
      });

      toast.success(`Batch complete: ${data.matched} matched, ${data.unmatched} unmatched, ${data.remaining} remaining`);

      // Continue if auto-backfilling and there are more to process
      if (autoBackfilling && data.remaining > 0) {
        setTimeout(() => handleBackfillPropertyLookup(data.nextOffset), 500);
      } else {
        setAutoBackfilling(false);
      }
    } catch (error: any) {
      console.error('Error backfilling property lookup:', error);
      toast.error('Failed to backfill property lookup: ' + error.message);
      setAutoBackfilling(false);
    } finally {
      if (!autoBackfilling) {
        setBackfilling(false);
      }
    }
  };

  const handleAutoBackfill = () => {
    setAutoBackfilling(true);
    setBackfillResults(null);
    setBackfillProgress(null);
    handleBackfillPropertyLookup(0);
  };

  const stopAutoBackfill = () => {
    setAutoBackfilling(false);
  };

  return (
    <AppLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold">Settings</h1>
          <p className="text-muted-foreground">Configure integrations and preferences</p>
        </div>

        <Tabs defaultValue="general" className="space-y-6">
          <TabsList className="flex-wrap">
            <TabsTrigger value="general">General</TabsTrigger>
            {isAdmin && <TabsTrigger value="webhooks">Webhooks</TabsTrigger>}
            {isAdmin && <TabsTrigger value="api-keys">API Keys</TabsTrigger>}
            {isAdmin && <TabsTrigger value="csv-import">CSV Import</TabsTrigger>}
            {isAdmin && <TabsTrigger value="supplementary-leads">Supplementary Leads</TabsTrigger>}
            {isAdmin && <TabsTrigger value="system">System</TabsTrigger>}
            {isAdmin && <TabsTrigger value="repair">Repair Tools</TabsTrigger>}
          </TabsList>

          <TabsContent value="general" className="space-y-6">
            <OrganizationTab
              user={user}
              organizationId={organizationId}
              campaigns={campaigns}
              setCampaigns={setCampaigns}
              forwardingEmail={forwardingEmail}
              setForwardingEmail={setForwardingEmail}
              rejectionTemplates={rejectionTemplates}
              setRejectionTemplates={setRejectionTemplates}
              enableRejectionEmails={enableRejectionEmails}
              setEnableRejectionEmails={setEnableRejectionEmails}
            />
          </TabsContent>

          {isAdmin && (
            <TabsContent value="webhooks" className="space-y-6">
              <WebhookTab user={user} />
            </TabsContent>
          )}

          {isAdmin && (
            <TabsContent value="api-keys" className="space-y-6">
              <APIKeysTab organizationId={organizationId} />
            </TabsContent>
          )}

          {isAdmin && (
            <TabsContent value="system" className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle>Maintenance Mode</CardTitle>
                  <CardDescription>
                    Control system-wide maintenance mode. Admins can always access the system.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="space-y-0.5">
                      <Label>Enable Maintenance Mode</Label>
                      <p className="text-sm text-muted-foreground">
                        Prevent non-admin users from accessing the system
                      </p>
                    </div>
                    <Switch
                      checked={maintenanceEnabled}
                      onCheckedChange={toggleMaintenanceMode}
                    />
                  </div>
                  
                  <div className="space-y-2">
                    <Label htmlFor="maintenance-message">Maintenance Message</Label>
                    <Textarea
                      id="maintenance-message"
                      value={maintenanceMessage}
                      onChange={(e) => setMaintenanceMessage(e.target.value)}
                      placeholder="Enter the message users will see during maintenance"
                      rows={3}
                    />
                    <Button
                      onClick={async () => {
                        try {
                          const { error } = await supabase
                            .from('system_settings' as any)
                            .update({
                              value: { enabled: maintenanceEnabled, message: maintenanceMessage },
                              updated_by: user?.id
                            })
                            .eq('key', 'maintenance_mode');
                          
                          if (error) throw error;
                          toast.success('Message updated');
                        } catch (error) {
                          toast.error('Failed to update message');
                        }
                      }}
                      size="sm"
                    >
                      Save Message
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          )}

          {isAdmin && (
            <TabsContent value="csv-import" className="space-y-6">
              <CSVImportTab />
            </TabsContent>
          )}

          {isAdmin && (
            <TabsContent value="supplementary-leads" className="space-y-6">
              <SupplementaryLeadDataTab organizationId={organizationId} />
            </TabsContent>
          )}

          {isAdmin && (
            <TabsContent value="repair" className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Wrench className="h-5 w-5" />
                    Repair Broken Replies
                  </CardTitle>
                  <CardDescription>
                    Find and repair replies with final status but missing assignment data. This tool fixes replies that were interrupted during processing.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex gap-2">
                    <div className="flex-1">
                      <Input
                        placeholder="Search by email or name..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            findBrokenReplies();
                          }
                        }}
                      />
                    </div>
                    <Button
                      onClick={findBrokenReplies}
                      disabled={loadingBroken}
                      variant="outline"
                    >
                      {loadingBroken ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Searching...
                        </>
                      ) : (
                        <>
                          <Search className="mr-2 h-4 w-4" />
                          Find Broken Replies
                        </>
                      )}
                    </Button>
                  </div>

                  {brokenReplies.length > 0 && (
                    <>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Checkbox
                            checked={selectedReplies.size === brokenReplies.length && brokenReplies.length > 0}
                            onCheckedChange={toggleAllReplies}
                          />
                          <span className="text-sm text-muted-foreground">
                            {selectedReplies.size} of {brokenReplies.length} selected
                          </span>
                        </div>
                        <div className="flex gap-2">
                          <Button
                            onClick={() => repairSelectedReplies(true)}
                            disabled={selectedReplies.size === 0 || repairing}
                            variant="outline"
                            size="sm"
                          >
                            Dry Run
                          </Button>
                          <Button
                            onClick={() => repairSelectedReplies(false)}
                            disabled={selectedReplies.size === 0 || repairing}
                            size="sm"
                          >
                            {repairing ? (
                              <>
                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                Repairing...
                              </>
                            ) : (
                              <>
                                <Wrench className="mr-2 h-4 w-4" />
                                Repair Selected
                              </>
                            )}
                          </Button>
                        </div>
                      </div>

                      <div className="border rounded-lg overflow-hidden">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead className="w-12"></TableHead>
                              <TableHead>Email</TableHead>
                              <TableHead>Name</TableHead>
                              <TableHead>Status</TableHead>
                              <TableHead>Date</TableHead>
                              <TableHead>Missing Fields</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {brokenReplies.map((reply) => (
                              <TableRow key={reply.id}>
                                <TableCell>
                                  <Checkbox
                                    checked={selectedReplies.has(reply.id)}
                                    onCheckedChange={() => toggleReplySelection(reply.id)}
                                  />
                                </TableCell>
                                <TableCell className="font-mono text-sm">{reply.lead_email}</TableCell>
                                <TableCell>{reply.lead_name || '-'}</TableCell>
                                <TableCell>
                                  <Badge variant="outline">{reply.status}</Badge>
                                </TableCell>
                                <TableCell className="text-sm text-muted-foreground">
                                  {new Date(reply.email_timestamp || reply.created_at).toLocaleDateString()}
                                </TableCell>
                                <TableCell>
                                  <div className="flex gap-1">
                                    {!reply.assigned_at && (
                                      <Badge variant="destructive" className="text-xs">assigned_at</Badge>
                                    )}
                                    {!reply.assigned_to && (
                                      <Badge variant="destructive" className="text-xs">assigned_to</Badge>
                                    )}
                                  </div>
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    </>
                  )}

                  {repairResults && (
                    <div className="p-4 bg-muted rounded-lg space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium">Total Processed:</span>
                        <span className="text-sm">{repairResults.total}</span>
                      </div>
                      <div className="flex items-center justify-between text-green-600">
                        <span className="text-sm font-medium">Successful:</span>
                        <span className="text-sm">{repairResults.successful}</span>
                      </div>
                      {repairResults.failed > 0 && (
                        <div className="flex items-center justify-between text-red-600">
                          <span className="text-sm font-medium">Failed:</span>
                          <span className="text-sm">{repairResults.failed}</span>
                        </div>
                      )}
                      {repairResults.dryRun && (
                        <div className="mt-2 p-2 bg-yellow-50 border border-yellow-200 rounded text-sm text-yellow-800">
                          This was a dry run. No changes were made to the database.
                        </div>
                      )}
                      {repairResults.results && repairResults.results.length > 0 && (
                        <div className="mt-4 max-h-60 overflow-y-auto space-y-2">
                          {repairResults.results.map((result: any, index: number) => (
                            <div 
                              key={index} 
                              className={`text-xs p-2 rounded ${result.success ? 'bg-green-50' : 'bg-red-50'}`}
                            >
                              <div className="font-mono">{result.replyId}</div>
                              {result.error && (
                                <div className="text-red-600 mt-1">{result.error}</div>
                              )}
                              {result.success && result.webhookSent && (
                                <div className="text-green-600 mt-1">✓ Webhook sent successfully</div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {brokenReplies.length === 0 && !loadingBroken && (
                    <div className="text-center py-8 text-muted-foreground">
                      <p>Click "Find Broken Replies" to search for replies that need repair.</p>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Property Backfill Tools */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Wrench className="h-5 w-5" />
                    Property Backfill Tools
                  </CardTitle>
                  <CardDescription>
                    Fix property_id links in replies table by matching property names and cleaning up junk properties.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  {/* Cleanup Junk Properties */}
                  <div className="space-y-3 p-4 border rounded-lg">
                    <div className="space-y-1">
                      <h4 className="font-medium">1. Cleanup Junk Properties</h4>
                      <p className="text-sm text-muted-foreground">
                        Unlink and delete properties with "Unknown" country or "Unnamed Property" name.
                      </p>
                    </div>
                    <Button
                      onClick={handleCleanupJunkProperties}
                      disabled={cleaningProperties}
                      variant="destructive"
                      size="sm"
                    >
                      {cleaningProperties ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Cleaning...
                        </>
                      ) : (
                        <>
                          <Wrench className="mr-2 h-4 w-4" />
                          Cleanup Junk Properties
                        </>
                      )}
                    </Button>

                    {cleanupResults && (
                      <div className="mt-3 p-3 bg-muted rounded-lg space-y-1 text-sm">
                        <div className="flex justify-between">
                          <span>Unlinked replies:</span>
                          <span className="font-medium">{cleanupResults.unlinked}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Deleted properties:</span>
                          <span className="font-medium">{cleanupResults.deleted}</span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Backfill Property Lookup */}
                  <div className="space-y-3 p-4 border rounded-lg">
                    <div className="space-y-1">
                      <h4 className="font-medium">2. Backfill Property Lookup</h4>
                      <p className="text-sm text-muted-foreground">
                        Match replies with property_name to existing Properties by name or email. Processes 100 replies at a time. Use "Run Until Complete" to automatically process all batches.
                      </p>
                    </div>

                    <div className="flex gap-2">
                      <Button
                        onClick={() => handleBackfillPropertyLookup(backfillProgress?.total ? backfillProgress.total - backfillProgress.remaining : 0)}
                        disabled={backfilling}
                        size="sm"
                        variant="outline"
                      >
                        {backfilling && !autoBackfilling ? (
                          <>
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            Processing Batch...
                          </>
                        ) : (
                          <>
                            <RefreshCw className="mr-2 h-4 w-4" />
                            Run Single Batch
                          </>
                        )}
                      </Button>

                      {!autoBackfilling ? (
                        <Button
                          onClick={handleAutoBackfill}
                          disabled={backfilling}
                          size="sm"
                        >
                          {backfilling ? (
                            <>
                              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                              Processing...
                            </>
                          ) : (
                            'Run Until Complete'
                          )}
                        </Button>
                      ) : (
                        <Button
                          onClick={stopAutoBackfill}
                          variant="destructive"
                          size="sm"
                        >
                          Stop Auto-Processing
                        </Button>
                      )}
                    </div>

                    {backfillProgress && (
                      <div className="mt-3 p-3 bg-blue-50 dark:bg-blue-950 rounded-lg space-y-1 text-sm">
                        <div className="flex justify-between">
                          <span className="font-medium">Progress:</span>
                          <span className="font-mono">
                            {backfillProgress.total - backfillProgress.remaining} / {backfillProgress.total}
                          </span>
                        </div>
                        <div className="flex justify-between text-amber-600">
                          <span>Remaining:</span>
                          <span className="font-medium">{backfillProgress.remaining}</span>
                        </div>
                      </div>
                    )}

                    {backfillResults && (
                      <div className="mt-3 p-3 bg-muted rounded-lg space-y-1 text-sm">
                        <div className="flex justify-between">
                          <span>Total processed:</span>
                          <span className="font-medium">{backfillResults.processed}</span>
                        </div>
                        <div className="flex justify-between text-green-600">
                          <span>Matched:</span>
                          <span className="font-medium">{backfillResults.matched}</span>
                        </div>
                        <div className="flex justify-between text-amber-600">
                          <span>Unmatched:</span>
                          <span className="font-medium">{backfillResults.unmatched}</span>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="text-xs text-muted-foreground p-3 bg-blue-50 dark:bg-blue-950 rounded-lg">
                    <p className="font-medium mb-1">📋 Recommended workflow:</p>
                    <ol className="list-decimal list-inside space-y-1 ml-2">
                      <li>First run "Cleanup Junk Properties" to unlink bad data</li>
                      <li>Then run "Backfill Property Lookup" to properly link replies</li>
                      <li>Run cleanup again to delete orphaned junk properties</li>
                    </ol>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          )}
        </Tabs>
      </div>
    </AppLayout>
  );
};

export default Settings;
