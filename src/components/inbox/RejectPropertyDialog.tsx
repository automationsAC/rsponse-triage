import { useState, useEffect } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Loader2, AlertTriangle, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { capitalizeName } from "@/lib/utils";
import { ACTION_TYPES } from "@/lib/actionTypes";

interface RejectPropertyDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  reply: {
    id: string;
    lead_email: string;
    lead_name: string;
    subject: string;
    instantly_data?: any;
  };
  language: "pl" | "de" | "es";
  onLanguageChange: (language: "pl" | "de" | "es") => void;
}

export function RejectPropertyDialog({
  open,
  onOpenChange,
  reply,
  language,
  onLanguageChange,
}: RejectPropertyDialogProps) {
  const [isSending, setIsSending] = useState(false);
  const [isLoadingTemplate, setIsLoadingTemplate] = useState(false);
  const [rejectionTemplate, setRejectionTemplate] = useState({ subject: "", body: "" });
  const [templateError, setTemplateError] = useState<string | null>(null);
  const [enableRejectionEmails, setEnableRejectionEmails] = useState(false);
  const [isCheckingEmailStatus, setIsCheckingEmailStatus] = useState(false);
  const [emailStatusChecked, setEmailStatusChecked] = useState(false);

  useEffect(() => {
    if (open) {
      checkRejectionEmailsEnabled();
    } else {
      // Reset state when dialog closes
      setEmailStatusChecked(false);
      setTemplateError(null);
    }
  }, [open]);

  // Only fetch template when language changes and emails are enabled
  useEffect(() => {
    if (open && emailStatusChecked && enableRejectionEmails) {
      fetchRejectionTemplate();
    }
  }, [language, emailStatusChecked, enableRejectionEmails]);

  const checkRejectionEmailsEnabled = async () => {
    setIsCheckingEmailStatus(true);
    setEmailStatusChecked(false);
    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError || !user) {
        setEmailStatusChecked(true);
        return;
      }

      const { data: profile } = await supabase
        .from('profiles')
        .select('organization_id')
        .eq('id', user.id)
        .single();

      if (!profile?.organization_id) {
        setEmailStatusChecked(true);
        return;
      }

      // Only fetch the enable_rejection_emails setting
      const { data: org } = await supabase.rpc('get_organization_safe_data', { 
        _org_id: profile.organization_id 
      });

      if (org?.[0]) {
        const settings = (org[0].settings as any) || {};
        const enabled = settings.enable_rejection_emails ?? false;
        setEnableRejectionEmails(enabled);
        
        // Only load template if emails are enabled
        if (enabled) {
          fetchRejectionTemplate();
        }
      }
      setEmailStatusChecked(true);
    } catch (error) {
      console.error('Error checking email status:', error);
      setEmailStatusChecked(true);
    } finally {
      setIsCheckingEmailStatus(false);
    }
  };

  const fetchRejectionTemplate = async () => {
    setIsLoadingTemplate(true);
    setTemplateError(null);
    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError) {
        console.error('Error getting user:', userError);
        throw userError;
      }
      if (!user) {
        setTemplateError('User not authenticated');
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('organization_id')
        .eq('id', user.id)
        .single();

      if (profileError) {
        console.error('Error fetching profile:', profileError);
        throw profileError;
      }

      if (!profile?.organization_id) {
        setTemplateError('Organization not found');
        return;
      }

      // Add timeout to prevent indefinite hanging
      const { data: org, error: orgError } = await Promise.race([
        supabase.rpc('get_organization_safe_data', { _org_id: profile.organization_id }),
        new Promise<{ data: null; error: { message: string } }>((resolve) => 
          setTimeout(() => resolve({ data: null, error: { message: 'Request timeout' } }), 10000)
        )
      ]);

      if (orgError) {
        console.error('Error fetching organization:', orgError);
        throw orgError;
      }

      if (!org || org.length === 0 || !org[0]) {
        setTemplateError('Organization settings not found. Please contact your administrator.');
        return;
      }

      const settings = (org[0].settings as any) || {};
      const templates = settings.rejection_templates || {};
      const enableEmails = settings.enable_rejection_emails ?? false;
      
      const template = templates[language];
      
      setEnableRejectionEmails(enableEmails);
      
      if (!template || !template.body || !template.subject) {
        const errorMsg = `Rejection template not configured for ${getLanguageName()} language. Please configure it in Settings.`;
        setTemplateError(errorMsg);
        setRejectionTemplate({ subject: "", body: "" });
        return;
      }
      
      setRejectionTemplate(template);
      setTemplateError(null);
    } catch (error) {
      console.error('Error fetching template:', error);
      const errorMsg = 'Failed to load rejection template. Please try again.';
      setTemplateError(errorMsg);
      setRejectionTemplate({ subject: "", body: "" });
    } finally {
      setIsLoadingTemplate(false);
    }
  };

  const handleSendRejection = async () => {
    setIsSending(true);
    try {
      // Get current user
      const { data: { user } } = await supabase.auth.getUser();
      
      const session = await supabase.auth.getSession();
      const { data, error } = await supabase.functions.invoke('send-rejection-email', {
        body: {
          replyId: reply.id,
          language,
        },
        headers: {
          Authorization: `Bearer ${session.data.session?.access_token}`,
        },
      });

      if (error) {
        console.error('Error sending rejection:', error);
        throw error;
      }

      // Log the rejection action
      const { data: profile } = await supabase
        .from("profiles")
        .select("organization_id")
        .eq("id", user?.id)
        .single();

      await supabase.from("action_logs").insert({
        reply_id: reply.id,
        action_type: ACTION_TYPES.REJECT,
        performed_by: user?.id,
        organization_id: profile?.organization_id,
        additional_data: {
          language: language,
          rejection_template_used: rejectionTemplate.subject
        }
      });

      if (enableRejectionEmails) {
        toast.success("Rejection email sent successfully");
      } else {
        toast.success("Reply marked as rejected (email sending is paused)");
      }
      onOpenChange(false);
      
      // Trigger refresh to ensure everything is in sync
      if ((window as any).refreshInbox) {
        (window as any).refreshInbox();
      }
        
    } catch (error: any) {
      console.error('Error sending rejection:', error);
      toast.error(`Failed to send rejection email: ${error.message || 'Unknown error'}`);
    } finally {
      setIsSending(false);
    }
  };

  const getLanguageName = () => {
    const names = { pl: "Polish", de: "German", es: "Spanish" };
    return names[language];
  };

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className={enableRejectionEmails ? "max-w-2xl" : "max-w-md"}>
        {isCheckingEmailStatus ? (
          // Quick loading state while checking email status
          <div className="p-6">
            <div className="flex items-center gap-3 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" />
              <span>Loading...</span>
            </div>
          </div>
        ) : enableRejectionEmails ? (
          // Full template UI when emails are enabled
          <>
            <AlertDialogHeader>
              <AlertDialogTitle className="flex items-center gap-2 text-destructive">
                <AlertTriangle className="h-5 w-5" />
                Confirm Property Rejection
              </AlertDialogTitle>
              <AlertDialogDescription className="space-y-3 text-left">
                <div className="flex items-center gap-2 text-sm text-green-600 dark:text-green-400 bg-green-50 dark:bg-green-950 p-2 rounded border border-green-200 dark:border-green-800">
                  <CheckCircle2 className="h-4 w-4" />
                  <span className="font-medium">Rejection emails are enabled - Email will be sent</span>
                </div>
                <p className="font-semibold text-foreground">
                  You are about to send a rejection email to:
                </p>
                <div className="bg-muted p-3 rounded-lg space-y-2">
                  <p><strong>Name:</strong> {capitalizeName(reply.lead_name)}</p>
                  <p><strong>Email:</strong> {reply.lead_email}</p>
                  
                  <div className="flex items-center gap-2">
                    <strong>Language:</strong>
                    <select 
                      value={language}
                      onChange={(e) => onLanguageChange(e.target.value as "pl" | "de" | "es")}
                      className="bg-background border rounded px-2 py-1 text-sm"
                    >
                      <option value="pl">Polish 🇵🇱</option>
                      <option value="de">German 🇩🇪</option>
                      <option value="es">Spanish 🇪🇸</option>
                    </select>
                  </div>
                  
                  <p><strong>Subject:</strong> {rejectionTemplate.subject || <span className="text-muted-foreground italic">No subject</span>}</p>
                </div>
                
                {templateError && (
                  <div className="bg-destructive/10 border border-destructive/20 p-3 rounded-lg">
                    <p className="font-semibold text-destructive mb-2">⚠️ Template Error:</p>
                    <p className="text-sm">{templateError}</p>
                  </div>
                )}
                
                {!templateError && (
                  <div className="bg-destructive/10 border border-destructive/20 p-3 rounded-lg">
                    <p className="font-semibold text-destructive mb-2">⚠️ Warning:</p>
                    <p className="text-sm">
                      This will immediately send an email rejection message to the property owner. 
                      This action cannot be undone.
                    </p>
                  </div>
                )}

                <div className="bg-muted p-3 rounded-lg">
                  <p className="font-semibold mb-2">Email Preview:</p>
                  <div className="text-sm whitespace-pre-wrap font-mono bg-background p-3 rounded border max-h-48 overflow-y-auto">
                    {isLoadingTemplate ? (
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Loading template...
                      </div>
                    ) : templateError ? (
                      <div className="text-muted-foreground italic">
                        Template not available. Please configure it in Settings.
                      </div>
                    ) : (
                      rejectionTemplate.body || <span className="text-muted-foreground italic">No template configured</span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground mt-2">
                    💡 Variables like {"{{sendingAccountFirstName}}"} will be replaced when sending
                  </p>
                </div>
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={isSending}>
                Cancel
              </AlertDialogCancel>
              <AlertDialogAction
                onClick={handleSendRejection}
                disabled={isSending || isLoadingTemplate || !rejectionTemplate.body || !!templateError}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {isSending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Sending...
                  </>
                ) : (
                  "Yes, Send Rejection Email"
                )}
              </AlertDialogAction>
            </AlertDialogFooter>
          </>
        ) : (
          // Minimal quick confirmation when emails are paused
          <>
            <AlertDialogHeader>
              <AlertDialogTitle className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
                <AlertTriangle className="h-5 w-5" />
                Mark as Rejected
              </AlertDialogTitle>
              <AlertDialogDescription className="space-y-3 text-left">
                <div className="flex items-center gap-2 text-sm text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950 p-2 rounded border border-amber-200 dark:border-amber-800">
                  <AlertTriangle className="h-4 w-4" />
                  <span className="font-medium">Rejection emails are paused</span>
                </div>
                
                <div className="bg-muted p-3 rounded-lg space-y-2">
                  <p><strong>Name:</strong> {capitalizeName(reply.lead_name)}</p>
                  <p><strong>Email:</strong> {reply.lead_email}</p>
                </div>

                <p className="text-sm text-muted-foreground">
                  This will mark the reply as rejected without sending an email.
                </p>
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={isSending}>
                Cancel
              </AlertDialogCancel>
              <AlertDialogAction
                onClick={handleSendRejection}
                disabled={isSending}
                className="bg-amber-600 text-white hover:bg-amber-700 dark:bg-amber-700 dark:hover:bg-amber-800"
              >
                {isSending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Marking as Rejected...
                  </>
                ) : (
                  "Mark as Rejected"
                )}
              </AlertDialogAction>
            </AlertDialogFooter>
          </>
        )}
      </AlertDialogContent>
    </AlertDialog>
  );
}
