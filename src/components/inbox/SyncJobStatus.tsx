import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, Circle, Loader2, XCircle } from "lucide-react";

interface SyncJob {
  id: string;
  status: string;
  progress: any;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
  error_message: string | null;
}

export const SyncJobStatus = () => {
  const [jobs, setJobs] = useState<SyncJob[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchJobs = async () => {
    try {
      const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000).toISOString();
      
      const { data, error } = await supabase
        .from('sync_jobs')
        .select('*')
        .or(`status.eq.pending,and(status.eq.processing,started_at.gte.${tenMinutesAgo})`)
        .order('created_at', { ascending: false })
        .limit(5);

      if (error) throw error;
      setJobs(data || []);
    } catch (error) {
      console.error('Error fetching sync jobs:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchJobs();
    
    // Poll for updates every 10 seconds for better performance
    const interval = setInterval(() => {
      fetchJobs();
    }, 10000);

    return () => clearInterval(interval);
  }, []); // Only run once on mount

  if (loading || jobs.length === 0) return null;

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'completed':
        return <CheckCircle2 className="h-4 w-4 text-green-500" />;
      case 'processing':
        return <Loader2 className="h-4 w-4 text-blue-500 animate-spin" />;
      case 'failed':
        return <XCircle className="h-4 w-4 text-red-500" />;
      default:
        return <Circle className="h-4 w-4 text-gray-400" />;
    }
  };

  const getStatusBadge = (status: string) => {
    const variants: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
      pending: "secondary",
      processing: "default",
      completed: "outline",
      failed: "destructive"
    };
    return (
      <Badge variant={variants[status] || "secondary"}>
        {status}
      </Badge>
    );
  };

  return (
    <div className="space-y-2">
      {jobs.map((job) => (
        <Card key={job.id} className="p-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2 flex-1">
              {getStatusIcon(job.status)}
              <div className="flex-1 space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium">Lead Sync</span>
                  {getStatusBadge(job.status)}
                </div>
                
                {job.progress && job.status !== 'pending' && (
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span>{job.progress?.processed || 0} leads synced</span>
                      {job.progress?.campaigns?.length > 0 && (
                        <span>• {job.progress.campaigns.length} campaigns</span>
                      )}
                    </div>
                    {job.status === 'processing' && (job.progress?.total || 0) > 0 && (
                      <Progress 
                        value={((job.progress?.processed || 0) / (job.progress?.total || 1)) * 100} 
                        className="h-1"
                      />
                    )}
                  </div>
                )}
                
                {job.error_message && (
                  <p className="text-xs text-red-500">{job.error_message}</p>
                )}
              </div>
            </div>
            
            <time className="text-xs text-muted-foreground whitespace-nowrap">
              {new Date(job.created_at).toLocaleTimeString()}
            </time>
          </div>
        </Card>
      ))}
    </div>
  );
};
