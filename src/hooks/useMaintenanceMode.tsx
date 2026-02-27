import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';

interface MaintenanceMode {
  enabled: boolean;
  message: string;
}

export function useMaintenanceMode() {
  const [maintenanceMode, setMaintenanceMode] = useState<MaintenanceMode>({
    enabled: false,
    message: ''
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchMaintenanceMode();

    const channel = supabase
      .channel('system_settings_changes')
      .on(
        'postgres_changes' as any,
        {
          event: '*',
          schema: 'public',
          table: 'system_settings',
          filter: 'key=eq.maintenance_mode'
        },
        () => {
          fetchMaintenanceMode();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const fetchMaintenanceMode = async () => {
    try {
      // Add timeout to prevent hanging if table doesn't exist
      const timeoutPromise = new Promise((_, reject) => 
        setTimeout(() => reject(new Error('Timeout')), 3000)
      );

      const queryPromise = supabase
        .from('system_settings' as any)
        .select('value')
        .eq('key', 'maintenance_mode')
        .single();

      const result = await Promise.race([queryPromise, timeoutPromise]) as any;

      if (result.error) throw result.error;
      
      if (result.data) {
        const modeData = (result.data as any).value as MaintenanceMode;
        setMaintenanceMode(modeData);
      }
    } catch (error) {
      console.error('Error fetching maintenance mode:', error);
      // Default to maintenance disabled if table doesn't exist yet
      setMaintenanceMode({ enabled: false, message: '' });
    } finally {
      setLoading(false);
    }
  };

  return { maintenanceMode, loading };
}
