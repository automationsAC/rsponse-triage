import { useState } from "react";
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
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Ban } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

interface BlocklistDialogProps {
  email: string;
  replyId?: string;
  onClose: () => void;
}

export const BlocklistDialog = ({ email, replyId, onClose }: BlocklistDialogProps) => {
  const [step, setStep] = useState<"select" | "confirm">("select");
  const [blockType, setBlockType] = useState<"email" | "domain">("email");
  const [isLoading, setIsLoading] = useState(false);

  const domain = email.split("@")[1];

  const handleContinue = () => {
    setStep("confirm");
  };

  const handleConfirm = async () => {
    setIsLoading(true);
    try {
      const session = await supabase.auth.getSession();
      const { data, error } = await supabase.functions.invoke('add-to-blocklist', {
        body: { email, type: blockType, replyId },
        headers: {
          Authorization: `Bearer ${session.data.session?.access_token}`,
        },
      });

      if (error) throw error;

      toast.success(data.message || "Successfully added to blocklist and marked as not interested");
      
      // Refresh the inbox if global refresh is available
      if (typeof (window as any).refreshInbox === 'function') {
        await (window as any).refreshInbox();
      }
      
      onClose();
    } catch (error: any) {
      console.error("Error adding to blocklist:", error);
      toast.error(error.message || "Failed to add to blocklist");
    } finally {
      setIsLoading(false);
    }
  };

  const handleBack = () => {
    setStep("select");
  };

  return (
    <AlertDialog open onOpenChange={onClose}>
      <AlertDialogContent>
        {step === "select" ? (
          <>
            <AlertDialogHeader>
              <AlertDialogTitle className="flex items-center gap-2">
                <Ban className="h-5 w-5 text-destructive" />
                Add to Blocklist
              </AlertDialogTitle>
              <AlertDialogDescription>
                Choose what you want to block:
              </AlertDialogDescription>
            </AlertDialogHeader>
            
            <RadioGroup value={blockType} onValueChange={(value: "email" | "domain") => setBlockType(value)}>
              <div className="flex items-center space-x-2 rounded-lg border p-4 cursor-pointer hover:bg-accent">
                <RadioGroupItem value="email" id="email" />
                <Label htmlFor="email" className="cursor-pointer flex-1">
                  <div className="font-medium">Block this email only</div>
                  <div className="text-sm text-muted-foreground">{email}</div>
                </Label>
              </div>
              
              <div className="flex items-center space-x-2 rounded-lg border p-4 cursor-pointer hover:bg-accent">
                <RadioGroupItem value="domain" id="domain" />
                <Label htmlFor="domain" className="cursor-pointer flex-1">
                  <div className="font-medium">Block entire domain</div>
                  <div className="text-sm text-muted-foreground">
                    All emails from @{domain}
                  </div>
                </Label>
              </div>
            </RadioGroup>

            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <Button type="button" onClick={handleContinue}>Continue</Button>
            </AlertDialogFooter>
          </>
        ) : (
          <>
            <AlertDialogHeader>
              <AlertDialogTitle className="flex items-center gap-2 text-destructive">
                <Ban className="h-5 w-5" />
                Confirm Blocklist Action
              </AlertDialogTitle>
              <AlertDialogDescription className="space-y-2">
                <p className="font-medium">You are about to block:</p>
                <p className="text-foreground">
                  {blockType === "email" ? (
                    <span className="font-mono bg-muted px-2 py-1 rounded">{email}</span>
                  ) : (
                    <span className="font-mono bg-muted px-2 py-1 rounded">All emails from @{domain}</span>
                  )}
                </p>
                <p className="text-destructive font-medium">
                  This action cannot be easily undone. No future emails from {blockType === "email" ? "this address" : "this domain"} will be received.
                </p>
              </AlertDialogDescription>
            </AlertDialogHeader>
            
            <AlertDialogFooter>
              <Button type="button" variant="outline" onClick={handleBack} disabled={isLoading}>
                Back
              </Button>
              <Button type="button" variant="destructive" onClick={handleConfirm} disabled={isLoading}>
                {isLoading ? "Blocking..." : "Yes, Block Now"}
              </Button>
            </AlertDialogFooter>
          </>
        )}
      </AlertDialogContent>
    </AlertDialog>
  );
};
