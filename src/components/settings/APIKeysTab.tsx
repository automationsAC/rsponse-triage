import { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Loader2, Key, CheckCircle2, AlertTriangle, Eye, EyeOff, ExternalLink } from "lucide-react";

interface APIKeysTabProps {
  organizationId: string | null;
}

export function APIKeysTab({ organizationId }: APIKeysTabProps) {
  const [instantlyApiKey, setInstantlyApiKey] = useState("");
  const [hubspotAccessToken, setHubspotAccessToken] = useState("");
  const [savingInstantly, setSavingInstantly] = useState(false);
  const [savingHubspot, setSavingHubspot] = useState(false);
  const [showInstantlyKey, setShowInstantlyKey] = useState(false);
  const [showHubspotKey, setShowHubspotKey] = useState(false);
  const [instantlyConfigured, setInstantlyConfigured] = useState(false);
  const [hubspotConfigured, setHubspotConfigured] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (organizationId) {
      checkApiKeyStatus();
    }
  }, [organizationId]);

  const checkApiKeyStatus = async () => {
    if (!organizationId) return;
    
    setLoading(true);
    try {
      // Check if Instantly API key exists in Vault
      const { data: instantlyData } = await supabase
        .rpc('get_org_secret', { 
          p_organization_id: organizationId, 
          p_secret_type: 'instantly_api_key' 
        });
      
      setInstantlyConfigured(!!instantlyData);

      // Check if HubSpot access token exists in Vault
      const { data: hubspotData } = await supabase
        .rpc('get_org_secret', { 
          p_organization_id: organizationId, 
          p_secret_type: 'hubspot_access_token' 
        });
      
      setHubspotConfigured(!!hubspotData);
    } catch (error) {
      console.error("Error checking API key status:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveInstantlyKey = async () => {
    if (!organizationId || !instantlyApiKey.trim()) {
      toast.error("Please enter an API key");
      return;
    }

    setSavingInstantly(true);
    try {
      const { error } = await supabase
        .rpc('store_org_secret', {
          p_organization_id: organizationId,
          p_secret_type: 'instantly_api_key',
          p_secret_value: instantlyApiKey.trim(),
          p_description: 'Instantly.ai API key for organization'
        });

      if (error) throw error;

      toast.success("Instantly API key saved securely");
      setInstantlyApiKey("");
      setInstantlyConfigured(true);
    } catch (error: any) {
      toast.error("Error saving API key: " + error.message);
      console.error("Error saving Instantly API key:", error);
    } finally {
      setSavingInstantly(false);
    }
  };

  const handleSaveHubspotToken = async () => {
    if (!organizationId || !hubspotAccessToken.trim()) {
      toast.error("Please enter an access token");
      return;
    }

    setSavingHubspot(true);
    try {
      const { error } = await supabase
        .rpc('store_org_secret', {
          p_organization_id: organizationId,
          p_secret_type: 'hubspot_access_token',
          p_secret_value: hubspotAccessToken.trim(),
          p_description: 'HubSpot access token for organization'
        });

      if (error) throw error;

      toast.success("HubSpot access token saved securely");
      setHubspotAccessToken("");
      setHubspotConfigured(true);
    } catch (error: any) {
      toast.error("Error saving access token: " + error.message);
      console.error("Error saving HubSpot token:", error);
    } finally {
      setSavingHubspot(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Instantly.ai API Key */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Key className="h-5 w-5" />
                Instantly.ai API Key
              </CardTitle>
              <CardDescription>
                Connect to Instantly.ai for email campaign management and reply syncing
              </CardDescription>
            </div>
            {instantlyConfigured ? (
              <Badge className="bg-green-500 hover:bg-green-600">
                <CheckCircle2 className="h-3 w-3 mr-1" />
                Configured
              </Badge>
            ) : (
              <Badge variant="destructive">
                <AlertTriangle className="h-3 w-3 mr-1" />
                Not Configured
              </Badge>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="instantly-key">API Key</Label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Input
                  id="instantly-key"
                  type={showInstantlyKey ? "text" : "password"}
                  placeholder={instantlyConfigured ? "••••••••••••••••••••" : "Enter your Instantly.ai API key"}
                  value={instantlyApiKey}
                  onChange={(e) => setInstantlyApiKey(e.target.value)}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="absolute right-2 top-1/2 -translate-y-1/2 h-7 w-7 p-0"
                  onClick={() => setShowInstantlyKey(!showInstantlyKey)}
                >
                  {showInstantlyKey ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </Button>
              </div>
              <Button 
                onClick={handleSaveInstantlyKey} 
                disabled={savingInstantly || !instantlyApiKey.trim()}
              >
                {savingInstantly ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  instantlyConfigured ? "Update Key" : "Save Key"
                )}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Your API key is stored securely in Supabase Vault and never exposed in the frontend.
            </p>
          </div>
          
          <div className="pt-2 border-t">
            <Button variant="outline" size="sm" asChild>
              <a 
                href="https://app.instantly.ai/app/settings/api" 
                target="_blank" 
                rel="noopener noreferrer"
              >
                <ExternalLink className="h-4 w-4 mr-2" />
                Get API Key from Instantly
              </a>
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* HubSpot Integration */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Key className="h-5 w-5" />
                HubSpot Integration
              </CardTitle>
              <CardDescription>
                Connect to HubSpot CRM for deal and contact management
              </CardDescription>
            </div>
            {hubspotConfigured ? (
              <Badge className="bg-green-500 hover:bg-green-600">
                <CheckCircle2 className="h-3 w-3 mr-1" />
                Configured
              </Badge>
            ) : (
              <Badge variant="secondary">
                <AlertTriangle className="h-3 w-3 mr-1" />
                Optional
              </Badge>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="hubspot-token">Private App Access Token</Label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Input
                  id="hubspot-token"
                  type={showHubspotKey ? "text" : "password"}
                  placeholder={hubspotConfigured ? "••••••••••••••••••••" : "Enter your HubSpot access token"}
                  value={hubspotAccessToken}
                  onChange={(e) => setHubspotAccessToken(e.target.value)}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="absolute right-2 top-1/2 -translate-y-1/2 h-7 w-7 p-0"
                  onClick={() => setShowHubspotKey(!showHubspotKey)}
                >
                  {showHubspotKey ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </Button>
              </div>
              <Button 
                onClick={handleSaveHubspotToken} 
                disabled={savingHubspot || !hubspotAccessToken.trim()}
              >
                {savingHubspot ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  hubspotConfigured ? "Update Token" : "Save Token"
                )}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Create a Private App in HubSpot with scopes: crm.objects.contacts, crm.objects.deals
            </p>
          </div>
          
          <div className="pt-2 border-t">
            <Button variant="outline" size="sm" asChild>
              <a 
                href="https://developers.hubspot.com/docs/api/private-apps" 
                target="_blank" 
                rel="noopener noreferrer"
              >
                <ExternalLink className="h-4 w-4 mr-2" />
                HubSpot Private Apps Guide
              </a>
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Security Notice */}
      <Card className="border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/30">
        <CardContent className="pt-6">
          <div className="flex items-start gap-3">
            <div className="shrink-0 p-2 rounded-lg bg-blue-100 dark:bg-blue-900">
              <Key className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            </div>
            <div>
              <h4 className="font-semibold text-blue-900 dark:text-blue-100 mb-1">
                Secure Storage
              </h4>
              <p className="text-sm text-blue-700 dark:text-blue-300">
                All API keys are encrypted and stored in Supabase Vault. They are only accessible 
                by authorized edge functions and are never exposed to the frontend after being saved.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
