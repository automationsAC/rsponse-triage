import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Loader2, CheckCircle2, RefreshCw, Mail, AlertTriangle } from "lucide-react";
import type { User } from "@supabase/supabase-js";

interface Campaign {
  id: string;
  instantly_campaign_id: string;
  campaign_name: string;
  is_tracked: boolean;
}

interface OrganizationTabProps {
  user: User | null;
  organizationId: string | null;
  campaigns: Campaign[];
  setCampaigns: (campaigns: Campaign[]) => void;
  forwardingEmail: string;
  setForwardingEmail: (email: string) => void;
  rejectionTemplates: {
    pl: { subject: string; body: string };
    de: { subject: string; body: string };
    es: { subject: string; body: string };
  };
  setRejectionTemplates: (templates: any) => void;
  enableRejectionEmails: boolean;
  setEnableRejectionEmails: (enabled: boolean) => void;
}

export function OrganizationTab({
  user,
  organizationId,
  campaigns,
  setCampaigns,
  forwardingEmail,
  setForwardingEmail,
  rejectionTemplates,
  setRejectionTemplates,
  enableRejectionEmails,
  setEnableRejectionEmails,
}: OrganizationTabProps) {
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [loadingCampaigns, setLoadingCampaigns] = useState(false);
  const [savingTemplates, setSavingTemplates] = useState(false);
  const [syncingLeads, setSyncingLeads] = useState(false);

  const handleSyncNow = async () => {
    if (!user) return;

    setSyncing(true);
    try {
      const { data, error } = await supabase.functions.invoke("sync-instantly-replies", {
        headers: {
          Authorization: `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
        },
      });

      if (error) throw error;

      toast.success(
        <div className="flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4" />
          <span>Synced {data.new} new replies!</span>
        </div>
      );
    } catch (error: any) {
      toast.error("Error syncing replies: " + error.message);
      console.error("Error syncing replies:", error);
    } finally {
      setSyncing(false);
    }
  };

  const handleFetchCampaigns = async () => {
    if (!user) return;

    setLoadingCampaigns(true);
    try {
      const { data, error } = await supabase.functions.invoke("fetch-instantly-campaigns", {
        headers: {
          Authorization: `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
        },
      });

      if (error) throw error;

      setCampaigns(data.campaigns || []);
      toast.success(`Synced ${data.synced} campaigns!`);
    } catch (error: any) {
      toast.error("Error fetching campaigns: " + error.message);
      console.error("Error fetching campaigns:", error);
    } finally {
      setLoadingCampaigns(false);
    }
  };

  const handleToggleCampaignTracking = async (campaignId: string, isTracked: boolean) => {
    try {
      const { error } = await supabase
        .from("campaigns")
        .update({ is_tracked: isTracked })
        .eq("id", campaignId);

      if (error) throw error;

      setCampaigns(campaigns.map(c => 
        c.id === campaignId ? { ...c, is_tracked: isTracked } : c
      ));

      toast.success(`Campaign ${isTracked ? 'enabled' : 'disabled'} for tracking`);
    } catch (error: any) {
      toast.error("Error updating campaign: " + error.message);
      console.error("Error updating campaign:", error);
    }
  };

  const handleUpdateEmail = async () => {
    if (!user) return;

    setLoading(true);
    try {
      const { error } = await supabase
        .from("profiles")
        .update({ forwarding_email: forwardingEmail })
        .eq("id", user.id);

      if (error) throw error;

      toast.success("Forwarding email updated!");
    } catch (error: any) {
      toast.error("Error updating email: " + error.message);
      console.error("Error updating email:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveRejectionTemplates = async () => {
    if (!organizationId) return;

    setSavingTemplates(true);
    try {
      // First get existing settings
      const { data: org } = await supabase
        .rpc('get_organization_safe_data', { _org_id: organizationId });

      const existingSettings = (org?.[0]?.settings as any) || {};

      // Update with rejection templates and enable flag
      const { error } = await supabase
        .from("organizations")
        .update({ 
          settings: {
            ...existingSettings,
            rejection_templates: rejectionTemplates,
            enable_rejection_emails: enableRejectionEmails
          }
        })
        .eq("id", organizationId);

      if (error) throw error;

      toast.success("Rejection email settings saved!");
    } catch (error: any) {
      toast.error("Error saving templates: " + error.message);
      console.error("Error saving templates:", error);
    } finally {
      setSavingTemplates(false);
    }
  };

  const handleSyncCampaignLeads = async () => {
    if (!user) return;

    setSyncingLeads(true);
    try {
      const { data, error } = await supabase.functions.invoke("sync-campaign-leads", {
        headers: {
          Authorization: `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
        },
      });

      if (error) throw error;

      toast.success(
        <div className="flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4" />
          <span>Synced {data.synced} leads from {data.campaigns} campaigns!</span>
        </div>
      );
    } catch (error: any) {
      toast.error("Error syncing leads: " + error.message);
      console.error("Error syncing leads:", error);
    } finally {
      setSyncingLeads(false);
    }
  };



  return (
    <div className="space-y-6">
      {/* Instantly.ai Integration */}
      <Card>
        <CardHeader>
          <CardTitle>Instantly.ai Integration</CardTitle>
          <CardDescription>
            Sync campaigns and replies from Instantly.ai
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Instantly.ai API key is configured via secrets. Contact your administrator to update it.
          </p>
          <Button onClick={handleSyncNow} variant="outline" disabled={syncing}>
            {syncing ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Syncing...
              </>
            ) : (
              "Sync Now"
            )}
          </Button>
        </CardContent>
      </Card>



      {/* Campaign Tracking */}
      {organizationId && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Campaign Tracking</CardTitle>
                <CardDescription>
                  Select which campaigns to track for responses
                </CardDescription>
              </div>
              <div className="flex gap-2">
                <Button 
                  onClick={handleSyncCampaignLeads} 
                  variant="outline" 
                  size="sm"
                  disabled={syncingLeads}
                >
                  {syncingLeads ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Syncing Leads...
                    </>
                  ) : (
                    <>
                      <RefreshCw className="mr-2 h-4 w-4" />
                      Sync Leads
                    </>
                  )}
                </Button>
                <Button 
                  onClick={handleFetchCampaigns} 
                  variant="outline" 
                  size="sm"
                  disabled={loadingCampaigns}
                >
                  {loadingCampaigns ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Loading...
                    </>
                  ) : (
                    <>
                      <RefreshCw className="mr-2 h-4 w-4" />
                      Refresh Campaigns
                    </>
                  )}
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {campaigns.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No campaigns found. Click "Refresh Campaigns" to sync from Instantly.ai
              </p>
            ) : (
              <div className="space-y-3">
                {campaigns.map((campaign) => (
                  <div 
                    key={campaign.id}
                    className="flex items-center justify-between p-3 border rounded-lg"
                  >
                    <div className="flex-1">
                      <p className="font-medium">{campaign.campaign_name}</p>
                      <p className="text-xs text-muted-foreground">
                        ID: {campaign.instantly_campaign_id}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Label 
                        htmlFor={`campaign-${campaign.id}`}
                        className="text-sm cursor-pointer"
                      >
                        {campaign.is_tracked ? "Tracking" : "Not tracking"}
                      </Label>
                      <Switch
                        id={`campaign-${campaign.id}`}
                        checked={campaign.is_tracked}
                        onCheckedChange={(checked) => 
                          handleToggleCampaignTracking(campaign.id, checked)
                        }
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Email Forwarding */}
      <Card>
        <CardHeader>
          <CardTitle>Email Forwarding</CardTitle>
          <CardDescription>
            Lead notifications will be forwarded to this email address. By default, we use your account email, but you can change it to any email you prefer.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="forwarding-email">Forwarding Email</Label>
            <Input
              id="forwarding-email"
              type="email"
              placeholder="your-email@example.com"
              value={forwardingEmail}
              onChange={(e) => setForwardingEmail(e.target.value)}
            />
          </div>
          <Button onClick={handleUpdateEmail} disabled={loading}>
            {loading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Updating...
              </>
            ) : (
              "Update Email"
            )}
          </Button>
        </CardContent>
      </Card>

      {/* Rejection Email Templates */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Mail className="h-5 w-5" />
            Rejection Email Templates
          </CardTitle>
          <CardDescription>
            Configure pre-set rejection email templates for different languages
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Email Sending Toggle */}
          <div className="space-y-3 pb-4 border-b">
            <div className="flex items-center justify-between">
              <div className="space-y-1">
                <Label htmlFor="enable-rejection-emails" className="text-base font-semibold">
                  Send Rejection Emails
                </Label>
                <p className="text-sm text-muted-foreground">
                  Control whether rejection emails are actually sent to leads
                </p>
              </div>
              <Switch
                id="enable-rejection-emails"
                checked={enableRejectionEmails}
                onCheckedChange={setEnableRejectionEmails}
              />
            </div>
            
            {/* Status Indicator */}
            <div className={enableRejectionEmails 
              ? "flex items-center gap-2 text-sm p-3 rounded-lg bg-green-50 dark:bg-green-950 text-green-700 dark:text-green-400 border border-green-200 dark:border-green-800"
              : "flex items-center gap-2 text-sm p-3 rounded-lg bg-amber-50 dark:bg-amber-950 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800"
            }>
              <CheckCircle2 className={enableRejectionEmails ? "h-4 w-4" : "h-4 w-4 hidden"} />
              <AlertTriangle className={!enableRejectionEmails ? "h-4 w-4" : "h-4 w-4 hidden"} />
              <div className="flex-1">
                <p className="font-medium">
                  {enableRejectionEmails 
                    ? "✅ Rejection emails are ENABLED"
                    : "⏸️ Rejection emails are PAUSED"
                  }
                </p>
                {!enableRejectionEmails && (
                  <p className="text-xs mt-1 opacity-90">
                    When paused, clicking 'Reject' will update the status and log the action, but NO email will be sent to the lead.
                  </p>
                )}
              </div>
            </div>
          </div>
          <Tabs defaultValue="pl">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="pl">Polish</TabsTrigger>
              <TabsTrigger value="de">German</TabsTrigger>
              <TabsTrigger value="es">Spanish</TabsTrigger>
            </TabsList>
            <TabsContent value="pl" className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="subject-pl">Subject Line</Label>
                <Input
                  id="subject-pl"
                  placeholder="e.g., Aktualizacja dotycząca zgłoszenia Twojego obiektu na AlohaCamp"
                  value={rejectionTemplates.pl.subject}
                  onChange={(e) => setRejectionTemplates({ 
                    ...rejectionTemplates, 
                    pl: { ...rejectionTemplates.pl, subject: e.target.value }
                  })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="template-pl">Email Body</Label>
                <Textarea
                  id="template-pl"
                  placeholder="Enter Polish rejection email template... Use {{sendingAccountFirstName}} for variables"
                  value={rejectionTemplates.pl.body}
                  onChange={(e) => setRejectionTemplates({ 
                    ...rejectionTemplates, 
                    pl: { ...rejectionTemplates.pl, body: e.target.value }
                  })}
                  rows={10}
                  className="font-mono text-sm"
                />
                <p className="text-xs text-muted-foreground">
                  💡 Available variables: {"{{sendingAccountFirstName}}"}, {"{{leadName}}"}, {"{{propertyName}}"}
                </p>
              </div>
            </TabsContent>
            <TabsContent value="de" className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="subject-de">Subject Line</Label>
                <Input
                  id="subject-de"
                  placeholder="e.g., Update zu Ihrer Objektanmeldung bei AlohaCamp"
                  value={rejectionTemplates.de.subject}
                  onChange={(e) => setRejectionTemplates({ 
                    ...rejectionTemplates, 
                    de: { ...rejectionTemplates.de, subject: e.target.value }
                  })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="template-de">Email Body</Label>
                <Textarea
                  id="template-de"
                  placeholder="Enter German rejection email template... Use {{sendingAccountFirstName}} for variables"
                  value={rejectionTemplates.de.body}
                  onChange={(e) => setRejectionTemplates({ 
                    ...rejectionTemplates, 
                    de: { ...rejectionTemplates.de, body: e.target.value }
                  })}
                  rows={10}
                  className="font-mono text-sm"
                />
                <p className="text-xs text-muted-foreground">
                  💡 Available variables: {"{{sendingAccountFirstName}}"}, {"{{leadName}}"}, {"{{propertyName}}"}
                </p>
              </div>
            </TabsContent>
            <TabsContent value="es" className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="subject-es">Subject Line</Label>
                <Input
                  id="subject-es"
                  placeholder="e.g., Actualización sobre el registro de su propiedad en AlohaCamp"
                  value={rejectionTemplates.es.subject}
                  onChange={(e) => setRejectionTemplates({ 
                    ...rejectionTemplates, 
                    es: { ...rejectionTemplates.es, subject: e.target.value }
                  })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="template-es">Email Body</Label>
                <Textarea
                  id="template-es"
                  placeholder="Enter Spanish rejection email template... Use {{sendingAccountFirstName}} for variables"
                  value={rejectionTemplates.es.body}
                  onChange={(e) => setRejectionTemplates({ 
                    ...rejectionTemplates, 
                    es: { ...rejectionTemplates.es, body: e.target.value }
                  })}
                  rows={10}
                  className="font-mono text-sm"
                />
                <p className="text-xs text-muted-foreground">
                  💡 Available variables: {"{{sendingAccountFirstName}}"}, {"{{leadName}}"}, {"{{propertyName}}"}
                </p>
              </div>
            </TabsContent>
          </Tabs>
          <Button onClick={handleSaveRejectionTemplates} disabled={savingTemplates}>
            {savingTemplates ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Saving...
              </>
            ) : (
              "Save Templates"
            )}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
