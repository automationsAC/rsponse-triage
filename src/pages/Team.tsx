import { useEffect, useState, useCallback } from "react";
import { AppLayout } from "@/components/layout/AppLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { UserPlus, Loader2, Mail, Shield, User, Trash2, UserX } from "lucide-react";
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

interface TeamMember {
  id: string;
  email: string;
  full_name: string | null;
  first_name: string | null;
  last_name: string | null;
  is_active: boolean;
  roles: string[];
  hubspot_owner_id: string | null;
}

interface Invitation {
  id: string;
  email: string;
  role: string;
  created_at: string;
  expires_at: string;
}

const Team = () => {
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"admin" | "analyst">("analyst");
  const [invitePassword, setInvitePassword] = useState("");
  const [sending, setSending] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [nameUpdateTimers, setNameUpdateTimers] = useState<Record<string, NodeJS.Timeout>>({});

  useEffect(() => {
    loadTeamData();
  }, []);

  const loadTeamData = async () => {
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

      // Get all team members
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, email, full_name, first_name, last_name, is_active, hubspot_owner_id")
        .eq("organization_id", profile.organization_id);

      if (profiles) {
        // Get roles for each member
        const membersWithRoles = await Promise.all(
          profiles.map(async (p) => {
            const { data: roles } = await supabase
              .from("user_roles")
              .select("role")
              .eq("user_id", p.id);
            
            return {
              ...p,
              roles: roles?.map(r => r.role) || [],
            };
          })
        );
        setTeamMembers(membersWithRoles);
      }

      // Get pending invitations
      const { data: invites } = await supabase
        .from("invitations")
        .select("*")
        .eq("organization_id", profile.organization_id)
        .is("accepted_at", null)
        .gt("expires_at", new Date().toISOString());

      setInvitations(invites || []);
    } catch (error: any) {
      console.error("Error loading team data:", error);
      toast.error("Failed to load team data");
    } finally {
      setLoading(false);
    }
  };

  const handleSendInvite = async () => {
    try {
      // Validate email
      const result = emailSchema.safeParse(inviteEmail);
      if (!result.success) {
        toast.error("Please enter a valid email address");
        return;
      }

      setSending(true);

      const { data: { session } } = await supabase.auth.getSession();
      
      if (!session?.access_token) {
        toast.error("Authentication error. Please refresh the page and try again.");
        return;
      }

      const { data, error } = await supabase.functions.invoke("send-team-invitation", {
        body: { 
          email: inviteEmail, 
          role: inviteRole,
          password: invitePassword || undefined 
        },
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
      });

      if (error) throw error;

      toast.success(invitePassword ? "User created successfully!" : "Invitation sent successfully!");
      setDialogOpen(false);
      setInviteEmail("");
      setInvitePassword("");
      setInviteRole("analyst");
      loadTeamData();
    } catch (error: any) {
      toast.error(error.message || "Failed to send invitation");
      console.error(error);
    } finally {
      setSending(false);
    }
  };

  const handleToggleActive = async (memberId: string, isActive: boolean) => {
    try {
      const { error } = await supabase
        .from("profiles")
        .update({ is_active: isActive })
        .eq("id", memberId);

      if (error) throw error;

      setTeamMembers(prev =>
        prev.map(m => m.id === memberId ? { ...m, is_active: isActive } : m)
      );

      toast.success(`Member ${isActive ? "activated" : "deactivated"}`);
    } catch (error: any) {
      toast.error("Failed to update member status");
      console.error(error);
    }
  };

  const handleDeleteInvitation = async (inviteId: string) => {
    try {
      const { error } = await supabase
        .from("invitations")
        .delete()
        .eq("id", inviteId);

      if (error) throw error;

      setInvitations(prev => prev.filter(i => i.id !== inviteId));
      toast.success("Invitation deleted");
    } catch (error: any) {
      toast.error("Failed to delete invitation");
      console.error(error);
    }
  };

  const handleRoleChange = async (memberId: string, newRole: "admin" | "analyst") => {
    try {
      // First, remove all existing roles for this user
      const { error: deleteError } = await supabase
        .from("user_roles")
        .delete()
        .eq("user_id", memberId);

      if (deleteError) throw deleteError;

      // Then add the new role
      const { error: insertError } = await supabase
        .from("user_roles")
        .insert({ user_id: memberId, role: newRole });

      if (insertError) throw insertError;

      // Update local state
      setTeamMembers(prev =>
        prev.map(m => m.id === memberId ? { ...m, roles: [newRole] } : m)
      );

      toast.success(`Role updated to ${newRole}`);
    } catch (error: any) {
      toast.error("Failed to update role");
      console.error(error);
    }
  };

  const handleHubSpotOwnerIdChange = async (memberId: string, hubspotOwnerId: string) => {
    try {
      const { error } = await supabase
        .from("profiles")
        .update({ hubspot_owner_id: hubspotOwnerId || null })
        .eq("id", memberId);

      if (error) throw error;

      setTeamMembers(prev =>
        prev.map(m => m.id === memberId ? { ...m, hubspot_owner_id: hubspotOwnerId || null } : m)
      );

      toast.success("HubSpot Owner ID updated");
    } catch (error: any) {
      toast.error("Failed to update HubSpot Owner ID");
      console.error(error);
    }
  };

  const handleNameChangeDebounced = useCallback((memberId: string, firstName: string, lastName: string) => {
    // Clear existing timer for this member
    if (nameUpdateTimers[memberId]) {
      clearTimeout(nameUpdateTimers[memberId]);
    }

    // Update local state immediately
    setTeamMembers(prev =>
      prev.map(m => m.id === memberId ? { 
        ...m, 
        first_name: firstName || null, 
        last_name: lastName || null,
        full_name: `${firstName} ${lastName}`.trim()
      } : m)
    );

    // Set new timer to update database after 1 second
    const timer = setTimeout(async () => {
      try {
        const { error } = await supabase
          .from("profiles")
          .update({ 
            first_name: firstName || null, 
            last_name: lastName || null 
          })
          .eq("id", memberId);

        if (error) throw error;
        toast.success("Name saved");
      } catch (error: any) {
        toast.error("Failed to save name");
        console.error(error);
      }
    }, 1000);

    setNameUpdateTimers(prev => ({ ...prev, [memberId]: timer }));
  }, [nameUpdateTimers]);

  const handleDeleteUser = async (memberId: string, memberEmail: string) => {
    if (!confirm(`Are you sure you want to remove ${memberEmail} from the organization? This action cannot be undone.`)) {
      return;
    }

    try {
      // First delete user roles
      const { error: rolesError } = await supabase
        .from("user_roles")
        .delete()
        .eq("user_id", memberId);

      if (rolesError) throw rolesError;

      // Then delete the profile
      const { error: profileError } = await supabase
        .from("profiles")
        .delete()
        .eq("id", memberId);

      if (profileError) throw profileError;

      setTeamMembers(prev => prev.filter(m => m.id !== memberId));
      toast.success("User removed successfully");
    } catch (error: any) {
      toast.error("Failed to remove user");
      console.error(error);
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
            <h1 className="text-3xl font-bold">Team</h1>
            <p className="text-muted-foreground">Manage app users and team member access</p>
          </div>
          {isAdmin && (
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
              <DialogTrigger asChild>
                <Button>
                  <UserPlus className="h-4 w-4 mr-2" />
                  Invite Member
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Invite Team Member</DialogTitle>
                  <DialogDescription>
                    Send an invitation to join your team
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4 mt-4">
                  <div className="space-y-2">
                    <Label htmlFor="email">Email Address</Label>
                    <Input
                      id="email"
                      type="email"
                      placeholder="teammate@example.com"
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="password">Password (Optional)</Label>
                    <Input
                      id="password"
                      type="password"
                      placeholder="Leave empty to send invitation email"
                      value={invitePassword}
                      onChange={(e) => setInvitePassword(e.target.value)}
                    />
                    <p className="text-xs text-muted-foreground">
                      If provided, user will be created immediately with this password. Otherwise, an invitation email will be sent.
                    </p>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="role">Role</Label>
                    <Select value={inviteRole} onValueChange={(v: any) => setInviteRole(v)}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="analyst">Analyst</SelectItem>
                        <SelectItem value="admin">Admin</SelectItem>
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground">
                      Analysts can view and manage leads. Admins can also invite members and manage settings.
                    </p>
                  </div>
                  <Button 
                    onClick={handleSendInvite} 
                    disabled={sending}
                    className="w-full"
                  >
                    {sending ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Sending...
                      </>
                    ) : (
                      <>
                        <Mail className="mr-2 h-4 w-4" />
                        Send Invitation
                      </>
                    )}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          )}
        </div>

        {/* Team Members */}
        <Card>
          <CardHeader>
            <CardTitle>Team Members ({teamMembers.length})</CardTitle>
          </CardHeader>
          <CardContent>
            {teamMembers.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">
                No team members yet. Invite your first team member to get started.
              </p>
            ) : (
              <div className="space-y-3">
                {teamMembers.map((member) => (
                  <div
                    key={member.id}
                    className="p-4 border rounded-lg space-y-4"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-4 flex-1">
                        <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
                          <User className="h-5 w-5 text-primary" />
                        </div>
                        <div className="flex-1">
                          <div className="flex items-center gap-2">
                            <p className="font-medium">{capitalizeName(member.full_name) || member.email}</p>
                          </div>
                          <p className="text-sm text-muted-foreground">{member.email}</p>
                          {isAdmin && (
                            <div className="flex gap-2 mt-2">
                              <Input
                                placeholder="First Name"
                                value={member.first_name || ""}
                                onChange={(e) => handleNameChangeDebounced(member.id, e.target.value, member.last_name || "")}
                                className="h-8 text-sm"
                              />
                              <Input
                                placeholder="Last Name"
                                value={member.last_name || ""}
                                onChange={(e) => handleNameChangeDebounced(member.id, member.first_name || "", e.target.value)}
                                className="h-8 text-sm"
                              />
                            </div>
                          )}
                        </div>
                        {isAdmin ? (
                          <div className="w-32">
                            <Select 
                              value={member.roles[0] || "analyst"} 
                              onValueChange={(v: "admin" | "analyst") => handleRoleChange(member.id, v)}
                            >
                              <SelectTrigger className="h-8">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="analyst">Analyst</SelectItem>
                                <SelectItem value="admin">Admin</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        ) : (
                          <div className="flex gap-2">
                            {member.roles.map(role => (
                              <Badge key={role} variant={role === 'admin' ? 'default' : 'secondary'}>
                                {role === 'admin' && <Shield className="h-3 w-3 mr-1" />}
                                {role}
                              </Badge>
                            ))}
                            {member.roles.length === 0 && (
                              <Badge variant="outline">No role</Badge>
                            )}
                          </div>
                        )}
                      </div>
                      {isAdmin && (
                        <div className="flex items-center gap-4 ml-4">
                          <div className="flex items-center gap-2">
                            <Label className="text-sm">
                              {member.is_active ? "Active" : "Inactive"}
                            </Label>
                            <Switch
                              checked={member.is_active}
                              onCheckedChange={(checked) => handleToggleActive(member.id, checked)}
                            />
                          </div>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleDeleteUser(member.id, member.email)}
                            className="text-destructive hover:text-destructive hover:bg-destructive/10"
                          >
                            <UserX className="h-4 w-4" />
                          </Button>
                        </div>
                      )}
                    </div>
                    {isAdmin && (
                      <div className="space-y-2">
                        <Label htmlFor={`hubspot-${member.id}`} className="text-xs text-muted-foreground">
                          HubSpot Owner ID
                        </Label>
                        <Input
                          id={`hubspot-${member.id}`}
                          placeholder="Enter HubSpot Owner ID"
                          value={member.hubspot_owner_id || ""}
                          onChange={(e) => handleHubSpotOwnerIdChange(member.id, e.target.value)}
                          className="h-8 text-sm"
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Pending Invitations */}
        {isAdmin && invitations.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Pending Invitations ({invitations.length})</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {invitations.map((invite) => (
                  <div
                    key={invite.id}
                    className="flex items-center justify-between p-4 border rounded-lg"
                  >
                    <div>
                      <p className="font-medium">{invite.email}</p>
                      <p className="text-sm text-muted-foreground">
                        Invited as {invite.role} • Expires {new Date(invite.expires_at).toLocaleDateString()}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDeleteInvitation(invite.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </AppLayout>
  );
};

export default Team;
