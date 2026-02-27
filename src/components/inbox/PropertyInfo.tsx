import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Star, MapPin, ExternalLink, Image as ImageIcon, Building2, MessageSquare, ChevronLeft, ChevronRight, X } from "lucide-react";
import PropertyMap from "./PropertyMap";
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useQuery } from "@tanstack/react-query";

interface PropertyInfoProps {
  enrichedData: {
    property_name: string;
    booking_url: string;
    images: any;
    description: string;
    rating: number;
    reviews: number;
    address_city_from_lead: string;
    latitude: number;
    longitude: number;
    facilities: any;
    type_from_lead: string;
    country: string;
    company: string;
    phone: string;
    computed_score: number;
  };
  fallbackPhotos?: string[];
}

const PropertyInfo = ({ enrichedData, fallbackPhotos = [] }: PropertyInfoProps) => {
  const [selectedImageIndex, setSelectedImageIndex] = useState<number | null>(null);
  
  // Fetch property status from Properties table
  const { data: propertyStatus } = useQuery({
    queryKey: ["property-status", enrichedData.property_name],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("Properties")
        .select("is_live_on_alohacamp")
        .eq("Property Name", enrichedData.property_name)
        .maybeSingle();
      
      if (error && error.code !== 'PGRST116') {
        console.error("Error fetching property status:", error);
      }
      return data;
    },
    enabled: !!enrichedData.property_name,
  });
  
  // Debug log to see what data we're actually getting
  useEffect(() => {
    console.log('PropertyInfo received enrichedData:', enrichedData);
    console.log('Rating:', enrichedData.rating);
    console.log('Reviews:', enrichedData.reviews);
    console.log('Type:', enrichedData.type_from_lead);
    console.log('Score:', enrichedData.computed_score);
  }, [enrichedData]);

  // Parse images - handle array, object, or use fallback photos
  const getImages = () => {
    const enrichedImages: string[] = [];
    
    if (enrichedData?.images) {
      if (Array.isArray(enrichedData.images)) {
        enrichedImages.push(...(enrichedData.images.filter(Boolean) as string[]));
      } else if (typeof enrichedData.images === 'object' && enrichedData.images !== null) {
        enrichedImages.push(...(Object.values(enrichedData.images).filter(Boolean) as string[]));
      }
    }
    
    return enrichedImages.length > 0 ? enrichedImages : (fallbackPhotos || []);
  };

  const images = getImages().slice(0, 6); // Show max 6 images

  // Keyboard navigation
  useEffect(() => {
    if (selectedImageIndex === null) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        navigatePrevious();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        navigateNext();
      } else if (e.key === 'Escape') {
        setSelectedImageIndex(null);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedImageIndex, images.length]);

  const navigateNext = () => {
    if (selectedImageIndex === null) return;
    setSelectedImageIndex((selectedImageIndex + 1) % images.length);
  };

  const navigatePrevious = () => {
    if (selectedImageIndex === null) return;
    setSelectedImageIndex((selectedImageIndex - 1 + images.length) % images.length);
  };

  return (
    <div className="space-y-4">
      <Card className="p-6">
        <div className="space-y-6">
          {/* Header with Property Name and View Button */}
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1">
              <h3 className="font-semibold text-xl leading-tight">{enrichedData.property_name}</h3>
              {enrichedData.type_from_lead && (
                <p className="text-sm text-muted-foreground mt-1">{enrichedData.type_from_lead}</p>
              )}
            </div>
            {enrichedData.booking_url && (
              <Button size="sm" variant="outline" asChild className="shrink-0">
                <a href={enrichedData.booking_url} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="h-4 w-4 mr-2" />
                  View Listing
                </a>
              </Button>
            )}
          </div>

          {/* Scores Section */}
          {(enrichedData.rating || enrichedData.computed_score || propertyStatus) && (
            <div className="flex flex-wrap items-center gap-3">
              {enrichedData.rating && enrichedData.rating > 0 && (
                <div className="flex items-center gap-2">
                  <Badge variant="secondary" className="bg-green-50 text-green-700 hover:bg-green-50 border-green-200">
                    <Star className="h-3.5 w-3.5 fill-green-600 text-green-600 mr-1.5" />
                    <span className="font-semibold">{enrichedData.rating.toFixed(1)}</span>
                  </Badge>
                  {enrichedData.reviews && enrichedData.reviews > 0 && (
                    <span className="text-sm text-muted-foreground">
                      ({enrichedData.reviews.toLocaleString()} reviews)
                    </span>
                  )}
                </div>
              )}
              {enrichedData.computed_score && enrichedData.computed_score > 0 && (
                <Badge variant="secondary" className="bg-blue-50 text-blue-700 hover:bg-blue-50 border-blue-200">
                  <span className="font-semibold">Score: {enrichedData.computed_score}</span>
                </Badge>
              )}
              {propertyStatus?.is_live_on_alohacamp && (
                <Badge className="bg-green-500 hover:bg-green-600 text-white">
                  Already on Aloha
                </Badge>
              )}
            </div>
          )}

          {/* Address */}
          {(enrichedData.address_city_from_lead || enrichedData.country) && (
            <div className="flex items-start gap-3">
              <MapPin className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
              <div className="flex-1">
                <p className="text-sm font-medium">Location</p>
                <p className="text-sm text-muted-foreground">
                  {enrichedData.address_city_from_lead && enrichedData.country 
                    ? `${enrichedData.address_city_from_lead}, ${enrichedData.country}`
                    : enrichedData.address_city_from_lead || enrichedData.country}
                </p>
              </div>
            </div>
          )}
        </div>
      </Card>

      {/* Images Gallery */}
      {images.length > 0 && (
        <Card className="p-4">
          <h4 className="font-semibold text-sm mb-3 flex items-center gap-2">
            <ImageIcon className="h-4 w-4" />
            Property Photos
          </h4>
          <div className="grid grid-cols-3 gap-2">
            {images.map((img: string, idx: number) => (
              <div 
                key={idx} 
                className="aspect-video rounded-md overflow-hidden cursor-pointer hover:opacity-80 transition-opacity bg-muted"
                onClick={() => setSelectedImageIndex(idx)}
              >
                <img 
                  src={img} 
                  alt={`${enrichedData.property_name} - ${idx + 1}`}
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = '/placeholder.svg';
                  }}
                />
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Map */}
      {enrichedData.latitude && enrichedData.longitude && 
       typeof enrichedData.latitude === 'number' && 
       typeof enrichedData.longitude === 'number' && 
       !isNaN(enrichedData.latitude) && 
       !isNaN(enrichedData.longitude) && (
        <Card className="p-4">
          <h4 className="font-semibold text-sm mb-3 flex items-center gap-2">
            <MapPin className="h-4 w-4" />
            Location
          </h4>
          <div className="h-64 w-full rounded-lg overflow-hidden">
            <PropertyMap 
              latitude={Number(enrichedData.latitude)}
              longitude={Number(enrichedData.longitude)}
              propertyName={enrichedData.property_name}
            />
          </div>
        </Card>
      )}

      {/* Description */}
      {enrichedData.description && (
        <Card className="p-6">
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <MessageSquare className="h-4 w-4 text-muted-foreground" />
              <span>Description</span>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-wrap">
              {enrichedData.description}
            </p>
          </div>
        </Card>
      )}

      {/* Image Modal with Navigation */}
      {selectedImageIndex !== null && images[selectedImageIndex] && (
        <div 
          className="fixed inset-0 bg-black/90 z-50 flex items-center justify-center"
          onClick={() => setSelectedImageIndex(null)}
        >
          {/* Close button */}
          <Button
            variant="ghost"
            size="icon"
            className="absolute top-4 right-4 text-white hover:bg-white/20 z-10"
            onClick={(e) => {
              e.stopPropagation();
              setSelectedImageIndex(null);
            }}
          >
            <X className="h-6 w-6" />
          </Button>

          {/* Previous button */}
          {images.length > 1 && (
            <Button
              variant="ghost"
              size="icon"
              className="absolute left-4 top-1/2 -translate-y-1/2 text-white hover:bg-white/20 h-12 w-12"
              onClick={(e) => {
                e.stopPropagation();
                navigatePrevious();
              }}
            >
              <ChevronLeft className="h-8 w-8" />
            </Button>
          )}

          {/* Image */}
          <div className="relative max-w-[90vw] max-h-[90vh] p-4" onClick={(e) => e.stopPropagation()}>
            <img 
              src={images[selectedImageIndex]} 
              alt={`${enrichedData.property_name} - ${selectedImageIndex + 1}`}
              className="max-w-full max-h-[85vh] object-contain rounded-lg"
            />
            {/* Image counter */}
            <div className="absolute bottom-8 left-1/2 -translate-x-1/2 bg-black/60 text-white px-4 py-2 rounded-full text-sm">
              {selectedImageIndex + 1} / {images.length}
            </div>
          </div>

          {/* Next button */}
          {images.length > 1 && (
            <Button
              variant="ghost"
              size="icon"
              className="absolute right-4 top-1/2 -translate-y-1/2 text-white hover:bg-white/20 h-12 w-12"
              onClick={(e) => {
                e.stopPropagation();
                navigateNext();
              }}
            >
              <ChevronRight className="h-8 w-8" />
            </Button>
          )}
        </div>
      )}
    </div>
  );
};

export default PropertyInfo;
