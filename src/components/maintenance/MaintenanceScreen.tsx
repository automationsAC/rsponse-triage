import { Wrench, Clock } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';

interface MaintenanceScreenProps {
  message?: string;
}

export function MaintenanceScreen({ message }: MaintenanceScreenProps) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-background to-muted p-4">
      <Card className="w-full max-w-md">
        <CardContent className="pt-6 text-center space-y-6">
          <div className="flex justify-center">
            <div className="relative">
              <Wrench className="h-20 w-20 text-primary animate-pulse" />
              <Clock className="h-8 w-8 text-primary absolute -bottom-1 -right-1" />
            </div>
          </div>
          
          <div className="space-y-2">
            <h1 className="text-2xl font-bold text-foreground">
              Under Maintenance
            </h1>
            <p className="text-muted-foreground">
              {message || "We're currently performing system maintenance. We'll be back shortly!"}
            </p>
          </div>

          <div className="pt-4 text-sm text-muted-foreground">
            <p>Thank you for your patience</p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
