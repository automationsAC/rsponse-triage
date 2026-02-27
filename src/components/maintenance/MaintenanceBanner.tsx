import { Wrench } from 'lucide-react';

export function MaintenanceBanner() {
  return (
    <div className="bg-orange-500 text-white px-4 py-2 text-center text-sm font-medium">
      <Wrench className="inline h-4 w-4 mr-2" />
      Maintenance mode is active. Only admins can access the system.
    </div>
  );
}
