import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { RefreshCw, Loader2 } from "lucide-react";

type FilterType = 'all' | 'unenriched' | 'failed';

export function BulkReEnrichDialog() {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<FilterType>('unenriched');
  const [isProcessing, setIsProcessing] = useState(false);
  const { toast } = useToast();

  const handleReEnrich = async () => {
    setIsProcessing(true);

    try {
      const session = await supabase.auth.getSession();
      const { data, error } = await supabase.functions.invoke('bulk-re-enrich-replies', {
        body: { filter, batchSize: 10 },
        headers: {
          Authorization: `Bearer ${session.data.session?.access_token}`,
        },
      });

      if (error) {
        throw error;
      }

      toast({
        title: "Re-enrichment Started",
        description: `Processing ${data.total} replies in the background. This may take a few minutes.`,
      });

      setOpen(false);
    } catch (error) {
      console.error('Re-enrichment error:', error);
      toast({
        title: "Re-enrichment Failed",
        description: error.message || "Failed to start re-enrichment process",
        variant: "destructive",
      });
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <RefreshCw className="h-4 w-4 mr-2" />
          Re-enrich Replies
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>Bulk Re-enrich Replies</DialogTitle>
          <DialogDescription>
            Re-process existing replies with the latest enrichment logic to fetch property data and images.
          </DialogDescription>
        </DialogHeader>
        
        <div className="space-y-4 py-4">
          <div className="space-y-3">
            <Label>Which replies to re-enrich?</Label>
            <RadioGroup value={filter} onValueChange={(value) => setFilter(value as FilterType)}>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="unenriched" id="unenriched" />
                <Label htmlFor="unenriched" className="font-normal cursor-pointer">
                  Only unenriched replies (no property data)
                </Label>
              </div>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="failed" id="failed" />
                <Label htmlFor="failed" className="font-normal cursor-pointer">
                  New and pending replies
                </Label>
              </div>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="all" id="all" />
                <Label htmlFor="all" className="font-normal cursor-pointer">
                  All replies in organization
                </Label>
              </div>
            </RadioGroup>
          </div>

          <div className="rounded-md bg-muted p-3 text-sm">
            <p className="text-muted-foreground">
              The re-enrichment process runs in the background and may take several minutes depending on the number of replies.
              You'll receive a notification when it's complete.
            </p>
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => setOpen(false)}
            disabled={isProcessing}
          >
            Cancel
          </Button>
          <Button
            onClick={handleReEnrich}
            disabled={isProcessing}
          >
            {isProcessing ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Starting...
              </>
            ) : (
              <>
                <RefreshCw className="h-4 w-4 mr-2" />
                Start Re-enrichment
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
