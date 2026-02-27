import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { useState } from "react";
import { Building2, Home } from "lucide-react";

export type PropertyGroup = "EXCLUSIVE_PLACE" | "ROOMS";

interface PropertyGroupDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: (group: PropertyGroup) => void;
  isLoading?: boolean;
}

export function PropertyGroupDialog({
  open,
  onClose,
  onConfirm,
  isLoading = false,
}: PropertyGroupDialogProps) {
  const [selectedGroup, setSelectedGroup] = useState<PropertyGroup>("EXCLUSIVE_PLACE");

  const handleConfirm = () => {
    onConfirm(selectedGroup);
  };

  return (
    <AlertDialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <AlertDialogContent className="sm:max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle>Select Property Type</AlertDialogTitle>
          <AlertDialogDescription>
            Choose the property classification for this lead.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <RadioGroup
          value={selectedGroup}
          onValueChange={(value) => setSelectedGroup(value as PropertyGroup)}
          className="grid gap-4 py-4"
        >
          <div className="flex items-center space-x-3 rounded-lg border p-4 cursor-pointer hover:bg-accent transition-colors"
               onClick={() => setSelectedGroup("EXCLUSIVE_PLACE")}>
            <RadioGroupItem value="EXCLUSIVE_PLACE" id="exclusive" />
            <Label htmlFor="exclusive" className="flex items-center gap-3 cursor-pointer flex-1">
              <Home className="h-5 w-5 text-primary" />
              <div>
                <div className="font-medium">Exclusive Place</div>
                <div className="text-sm text-muted-foreground">
                  Entire property rental (vacation homes, villas, etc.)
                </div>
              </div>
            </Label>
          </div>

          <div className="flex items-center space-x-3 rounded-lg border p-4 cursor-pointer hover:bg-accent transition-colors"
               onClick={() => setSelectedGroup("ROOMS")}>
            <RadioGroupItem value="ROOMS" id="rooms" />
            <Label htmlFor="rooms" className="flex items-center gap-3 cursor-pointer flex-1">
              <Building2 className="h-5 w-5 text-primary" />
              <div>
                <div className="font-medium">Rooms</div>
                <div className="text-sm text-muted-foreground">
                  Individual room rentals (hotels, B&Bs, hostels, etc.)
                </div>
              </div>
            </Label>
          </div>
        </RadioGroup>

        <AlertDialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button onClick={handleConfirm} disabled={isLoading}>
            {isLoading ? "Processing..." : "Confirm"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
