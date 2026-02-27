import { useState } from 'react';
import { Button } from '@/components/ui/button';

interface PropertyMapProps {
  latitude: number;
  longitude: number;
  propertyName: string;
}

const PropertyMap = ({ latitude, longitude, propertyName }: PropertyMapProps) => {
  const [mapType, setMapType] = useState<'m' | 'k'>('m'); // m = map, k = satellite

  const mapUrl = `https://www.google.com/maps?q=${latitude},${longitude}&z=14&t=${mapType}&output=embed`;

  return (
    <div className="w-full h-full space-y-2">
      <div className="flex gap-2">
        <Button
          size="sm"
          variant={mapType === 'm' ? 'default' : 'outline'}
          onClick={() => setMapType('m')}
        >
          Map
        </Button>
        <Button
          size="sm"
          variant={mapType === 'k' ? 'default' : 'outline'}
          onClick={() => setMapType('k')}
        >
          Satellite
        </Button>
      </div>
      <iframe
        src={mapUrl}
        width="100%"
        height="300"
        style={{ border: 0 }}
        allowFullScreen
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
        className="rounded-lg"
        title={`Map location for ${propertyName}`}
      />
      <div className="text-xs text-muted-foreground text-center">
        {latitude.toFixed(6)}°N {longitude.toFixed(6)}°E
      </div>
    </div>
  );
};

export default PropertyMap;
