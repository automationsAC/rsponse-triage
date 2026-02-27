import { useEffect, useState } from "react";
import { AppLayout } from "@/components/layout/AppLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { UserPlus, Loader2, Mail, Trash2, User, Upload } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { z } from "zod";
import { capitalizeName } from "@/lib/utils";

const emailSchema = z.string().email("Invalid email address");

interface SalesRep {
  id: string;
  email: string;
  full_name: string;
  sales_region: string | null;
  rep_order: number | null;
  is_active: boolean;
  hubspot_owner_id: string | null;
}

const SalesReps = () => {
  const [salesReps, setSalesReps] = useState<SalesRep[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [bulkDialogOpen, setBulkDialogOpen] = useState(false);
  const [repEmail, setRepEmail] = useState("");
  const [repName, setRepName] = useState("");
  const [repRegion, setRepRegion] = useState<string>("");
  const [repOrder, setRepOrder] = useState<string>("1");
  const [repHubspotId, setRepHubspotId] = useState("");
  const [saving, setSaving] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [bulkRegion, setBulkRegion] = useState<string>("");

  useEffect(() => {
    loadSalesReps();
  }, []);

  const loadSalesReps = async () => {
    try {
      setLoading(true);
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      // Check if current user is admin
      const { data: userRoles } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", user.id);
      
      const adminRole = userRoles?.some(r => r.role === "admin");
      setIsAdmin(adminRole || false);

      // Get user's organization
      const { data: profile } = await supabase
        .from("profiles")
        .select("organization_id")
        .eq("id", user.id)
        .single();

      if (!profile?.organization_id) return;

      // Get all sales reps
      const { data: reps } = await supabase
        .from("sales_reps")
        .select("*")
        .eq("organization_id", profile.organization_id)
        .order("sales_region", { ascending: true })
        .order("rep_order", { ascending: true });

      setSalesReps(reps || []);
    } catch (error: any) {
      console.error("Error loading sales reps:", error);
      toast.error("Failed to load sales reps");
    } finally {
      setLoading(false);
    }
  };

  const handleAddRep = async () => {
    try {
      const result = emailSchema.safeParse(repEmail);
      if (!result.success) {
        toast.error("Please enter a valid email address");
        return;
      }

      if (!repName.trim()) {
        toast.error("Please enter a name");
        return;
      }

      if (!repRegion) {
        toast.error("Please select a region");
        return;
      }

      setSaving(true);

      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data: profile } = await supabase
        .from("profiles")
        .select("organization_id")
        .eq("id", user.id)
        .single();

      if (!profile?.organization_id) return;

      const { error } = await supabase
        .from("sales_reps")
        .insert({
          organization_id: profile.organization_id,
          email: repEmail,
          full_name: repName,
          sales_region: repRegion,
          rep_order: parseInt(repOrder) || 1,
          hubspot_owner_id: repHubspotId || null,
          is_active: true
        });

      if (error) throw error;

      toast.success("Sales rep added successfully!");
      setDialogOpen(false);
      setRepEmail("");
      setRepName("");
      setRepRegion("");
      setRepOrder("1");
      setRepHubspotId("");
      loadSalesReps();
    } catch (error: any) {
      toast.error(error.message || "Failed to add sales rep");
      console.error(error);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (repId: string, isActive: boolean) => {
    try {
      const { error } = await supabase
        .from("sales_reps")
        .update({ is_active: isActive })
        .eq("id", repId);

      if (error) throw error;

      setSalesReps(prev =>
        prev.map(r => r.id === repId ? { ...r, is_active: isActive } : r)
      );

      toast.success(`Sales rep ${isActive ? "activated" : "deactivated"}`);
    } catch (error: any) {
      toast.error("Failed to update sales rep status");
      console.error(error);
    }
  };

  const handleDeleteRep = async (repId: string) => {
    if (!confirm("Are you sure you want to delete this sales rep?")) return;

    try {
      const { error } = await supabase
        .from("sales_reps")
        .delete()
        .eq("id", repId);

      if (error) throw error;

      setSalesReps(prev => prev.filter(r => r.id !== repId));
      toast.success("Sales rep deleted");
    } catch (error: any) {
      toast.error("Failed to delete sales rep");
      console.error(error);
    }
  };

  const handleRegionChange = async (repId: string, region: string) => {
    try {
      const { error } = await supabase
        .from("sales_reps")
        .update({ sales_region: region })
        .eq("id", repId);

      if (error) throw error;

      setSalesReps(prev =>
        prev.map(r => r.id === repId ? { ...r, sales_region: region } : r)
      );

      toast.success("Region updated");
    } catch (error: any) {
      toast.error("Failed to update region");
      console.error(error);
    }
  };

  const handleOrderChange = async (repId: string, order: number) => {
    try {
      const { error } = await supabase
        .from("sales_reps")
        .update({ rep_order: order })
        .eq("id", repId);

      if (error) throw error;

      setSalesReps(prev =>
        prev.map(r => r.id === repId ? { ...r, rep_order: order } : r)
      );

      toast.success("Order updated");
    } catch (error: any) {
      toast.error("Failed to update order");
      console.error(error);
    }
  };

  const handleHubspotIdChange = async (repId: string, hubspotId: string) => {
    try {
      const { error } = await supabase
        .from("sales_reps")
        .update({ hubspot_owner_id: hubspotId })
        .eq("id", repId);

      if (error) throw error;

      setSalesReps(prev =>
        prev.map(r => r.id === repId ? { ...r, hubspot_owner_id: hubspotId } : r)
      );

      toast.success("HubSpot Owner ID updated");
    } catch (error: any) {
      toast.error("Failed to update HubSpot Owner ID");
      console.error(error);
    }
  };

  const handleBulkImport = async () => {
    if (!csvFile) {
      toast.error("Please select a CSV file");
      return;
    }

    if (!bulkRegion) {
      toast.error("Please select a region for all sales reps");
      return;
    }

    try {
      setSaving(true);
      
      const text = await csvFile.text();
      const lines = text.split('\n').filter(line => line.trim());
      
      // Skip header row
      const dataLines = lines.slice(1);
      
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data: profile } = await supabase
        .from("profiles")
        .select("organization_id")
        .eq("id", user.id)
        .single();

      if (!profile?.organization_id) return;

      const repsToInsert = [];
      let order = 1;

      for (const line of dataLines) {
        const [name, hubspotId] = line.split(',').map(s => s.trim());
        if (!name || !hubspotId) continue;

        // Extract email from name if possible, or create a placeholder
        const emailMatch = name.match(/[\w.-]+@[\w.-]+\.\w+/);
        const email = emailMatch ? emailMatch[0] : `${name.toLowerCase().replace(/\s+/g, '.')}@placeholder.com`;

        repsToInsert.push({
          organization_id: profile.organization_id,
          full_name: name,
          email: email,
          sales_region: bulkRegion,
          hubspot_owner_id: hubspotId,
          rep_order: order++,
          is_active: true
        });
      }

      if (repsToInsert.length === 0) {
        toast.error("No valid data found in CSV");
        return;
      }

      const { error } = await supabase
        .from("sales_reps")
        .insert(repsToInsert);

      if (error) throw error;

      toast.success(`Successfully imported ${repsToInsert.length} sales reps!`);
      setBulkDialogOpen(false);
      setCsvFile(null);
      setBulkRegion("");
      loadSalesReps();
    } catch (error: any) {
      toast.error(error.message || "Failed to import sales reps");
      console.error(error);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <AppLayout>
        <div className="flex items-center justify-center h-64">
          <Loader2 className="h-8 w-8 animate-spin" />
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold">Sales Representatives</h1>
            <p className="text-muted-foreground">Manage sales reps for HubSpot assignment (no app access required)</p>
          </div>
          {isAdmin && (
            <div className="flex gap-2">
              <Dialog open={bulkDialogOpen} onOpenChange={setBulkDialogOpen}>
                <DialogTrigger asChild>
                  <Button variant="outline">
                    <Upload className="h-4 w-4 mr-2" />
                    Bulk Import
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Bulk Import Sales Reps</DialogTitle>
                    <DialogDescription>
                      Upload a CSV file with columns: Sales Name, HubSpot Owner ID
                    </DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4 mt-4">
                    <div className="space-y-2">
                      <Label htmlFor="csv-file">CSV File</Label>
                      <Input
                        id="csv-file"
                        type="file"
                        accept=".csv"
                        onChange={(e) => setCsvFile(e.target.files?.[0] || null)}
                      />
                      <p className="text-xs text-muted-foreground">
                        Format: Sales Name, HubSpot Owner ID (one per line)
                      </p>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="bulk-region">Region (for all reps)</Label>
                      <Select value={bulkRegion} onValueChange={setBulkRegion}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select region" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="PL">Poland (PL)</SelectItem>
                          <SelectItem value="DE">Germany (DE)</SelectItem>
                          <SelectItem value="ES">Spain (ES)</SelectItem>
                          <SelectItem value="FR">France (FR)</SelectItem>
                          <SelectItem value="IT">Italy (IT)</SelectItem>
                          <SelectItem value="UK">United Kingdom (UK)</SelectItem>
                          <SelectItem value="US">United States (US)</SelectItem>
                          <SelectItem value="OTHER">Other</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <Button 
                      onClick={handleBulkImport} 
                      disabled={saving || !csvFile}
                      className="w-full"
                    >
                      {saving ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Importing...
                        </>
                      ) : (
                        <>
                          <Upload className="mr-2 h-4 w-4" />
                          Import Sales Reps
                        </>
                      )}
                    </Button>
                  </div>
                </DialogContent>
              </Dialog>
              <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                <DialogTrigger asChild>
                  <Button>
                    <UserPlus className="h-4 w-4 mr-2" />
                    Add Sales Rep
                  </Button>
                </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Add Sales Representative</DialogTitle>
                  <DialogDescription>
                    Add a sales rep for HubSpot deal assignment. They don't need app access.
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4 mt-4">
                  <div className="space-y-2">
                    <Label htmlFor="name">Full Name</Label>
                    <Input
                      id="name"
                      type="text"
                      placeholder="John Doe"
                      value={repName}
                      onChange={(e) => setRepName(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="email">Email Address (for HubSpot)</Label>
                    <Input
                      id="email"
                      type="email"
                      placeholder="sales@example.com"
                      value={repEmail}
                      onChange={(e) => setRepEmail(e.target.value)}
                    />
                    <p className="text-xs text-muted-foreground">
                      This email must match their HubSpot owner email
                    </p>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="region">Region</Label>
                    <Select value={repRegion} onValueChange={setRepRegion}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select region" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="PL">Poland (PL)</SelectItem>
                        <SelectItem value="DE">Germany (DE)</SelectItem>
                        <SelectItem value="ES">Spain (ES)</SelectItem>
                        <SelectItem value="FR">France (FR)</SelectItem>
                        <SelectItem value="IT">Italy (IT)</SelectItem>
                        <SelectItem value="UK">United Kingdom (UK)</SelectItem>
                        <SelectItem value="US">United States (US)</SelectItem>
                        <SelectItem value="OTHER">Other</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="hubspot-id">HubSpot Owner ID</Label>
                    <Input
                      id="hubspot-id"
                      type="text"
                      placeholder="1234567890"
                      value={repHubspotId}
                      onChange={(e) => setRepHubspotId(e.target.value)}
                    />
                    <p className="text-xs text-muted-foreground">
                      Numeric HubSpot owner ID for automatic assignment
                    </p>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="order">Order (for round-robin)</Label>
                    <Input
                      id="order"
                      type="number"
                      min="1"
                      placeholder="1"
                      value={repOrder}
                      onChange={(e) => setRepOrder(e.target.value)}
                    />
                  </div>
                  <Button 
                    onClick={handleAddRep} 
                    disabled={saving}
                    className="w-full"
                  >
                    {saving ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Adding...
                      </>
                    ) : (
                      <>
                        <Mail className="mr-2 h-4 w-4" />
                        Add Sales Rep
                      </>
                    )}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
            </div>
          )}
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Sales Representatives ({salesReps.length})</CardTitle>
          </CardHeader>
          <CardContent>
            {salesReps.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">
                No sales reps configured. Add your first sales rep to enable automatic HubSpot assignment.
              </p>
            ) : (
              <div className="space-y-3">
                {salesReps.map((rep) => (
                  <div
                    key={rep.id}
                    className="p-4 border rounded-lg space-y-4"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-4 flex-1">
                        <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
                          <User className="h-5 w-5 text-primary" />
                        </div>
                        <div className="flex-1">
                          <div className="flex items-center gap-2">
                            <p className="font-medium">{capitalizeName(rep.full_name)}</p>
                            {rep.sales_region && (
                              <Badge variant="default">
                                {rep.sales_region}
                              </Badge>
                            )}
                          </div>
                          <p className="text-sm text-muted-foreground">{rep.email}</p>
                        </div>
                      </div>
                      {isAdmin && (
                        <div className="flex items-center gap-4 ml-4">
                          <div className="flex items-center gap-2">
                            <Label className="text-sm">
                              {rep.is_active ? "Active" : "Inactive"}
                            </Label>
                            <Switch
                              checked={rep.is_active}
                              onCheckedChange={(checked) => handleToggleActive(rep.id, checked)}
                            />
                          </div>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleDeleteRep(rep.id)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      )}
                    </div>

                    {isAdmin && (
                      <div className="grid grid-cols-3 gap-4 pt-4 border-t">
                        <div className="space-y-1">
                          <Label className="text-xs text-muted-foreground">Region</Label>
                          <Select 
                            value={rep.sales_region || ""} 
                            onValueChange={(v) => handleRegionChange(rep.id, v)}
                          >
                            <SelectTrigger className="h-8">
                              <SelectValue placeholder="Select region" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="PL">Poland (PL)</SelectItem>
                              <SelectItem value="DE">Germany (DE)</SelectItem>
                              <SelectItem value="ES">Spain (ES)</SelectItem>
                              <SelectItem value="FR">France (FR)</SelectItem>
                              <SelectItem value="IT">Italy (IT)</SelectItem>
                              <SelectItem value="UK">United Kingdom (UK)</SelectItem>
                              <SelectItem value="US">United States (US)</SelectItem>
                              <SelectItem value="OTHER">Other</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-1">
                          <Label className="text-xs text-muted-foreground">HubSpot Owner ID</Label>
                          <Input
                            type="text"
                            placeholder="1234567890"
                            value={rep.hubspot_owner_id || ""}
                            onChange={(e) => handleHubspotIdChange(rep.id, e.target.value)}
                            className="h-8"
                          />
                        </div>

                        <div className="space-y-1">
                          <Label className="text-xs text-muted-foreground">Round-Robin Order</Label>
                          <Input
                            type="number"
                            min="1"
                            value={rep.rep_order || 1}
                            onChange={(e) => handleOrderChange(rep.id, parseInt(e.target.value) || 1)}
                            className="h-8"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
};

export default SalesReps;
