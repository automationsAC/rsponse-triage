import { NavLink, useLocation } from "react-router-dom";
import {
  LayoutDashboard,
  Inbox,
  Table2,
  Building2,
  Users,
  UserCog,
  Mail,
  FileText,
  Settings,
  TrendingUp,
  FileCheck2,
  AlertTriangle,
  ClipboardCheck,
} from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";

const menuItems = [
  { title: "Dashboard", url: "/dashboard", icon: LayoutDashboard },
  { title: "Inbox", url: "/", icon: Inbox },
  { title: "Lead Candidates", url: "/lead-candidates", icon: FileCheck2 },
  { title: "Handled Leads", url: "/handled-leads", icon: Table2 },
  { title: "Properties", url: "/properties", icon: Building2 },
  { title: "Sales Funnel", url: "/funnel", icon: TrendingUp },
  { title: "Team", url: "/team", icon: Users },
  { title: "Sales Reps", url: "/sales-reps", icon: UserCog },
  { title: "Sending Accounts", url: "/sending-accounts", icon: Mail },
  { title: "Audit Log", url: "/audit-log", icon: FileText },
  { title: "Webhook Errors", url: "/webhook-errors", icon: AlertTriangle },
  { title: "Quality Check", url: "/quality-check", icon: ClipboardCheck },
  { title: "Settings", url: "/settings", icon: Settings },
];

export function AppSidebar() {
  const { state } = useSidebar();
  const location = useLocation();
  const isCollapsed = state === "collapsed";

  const isActive = (path: string) => location.pathname === path;

  return (
    <Sidebar className={isCollapsed ? "w-16" : "w-60"} collapsible="icon">
      <SidebarContent>
        <div className="p-6">
          <h1 className={`font-bold text-sidebar-primary-foreground transition-all ${isCollapsed ? "text-lg" : "text-2xl"}`}>
            {isCollapsed ? "LF" : "LeadFlow"}
          </h1>
        </div>

        <SidebarGroup>
          <SidebarGroupLabel>Navigation</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {menuItems.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton asChild>
                    <NavLink
                      to={item.url}
                      className={({ isActive }) =>
                        isActive
                          ? "bg-sidebar-accent text-sidebar-accent-foreground"
                          : "hover:bg-sidebar-accent/50"
                      }
                    >
                      <item.icon className="h-4 w-4" />
                      {!isCollapsed && <span>{item.title}</span>}
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}
