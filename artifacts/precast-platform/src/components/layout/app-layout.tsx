import { Link, useLocation } from "wouter";
import { LayoutDashboard, HardHat, Settings, Database, Boxes, Truck, Search, Bell, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { cn } from "@/lib/utils";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface AppLayoutProps {
  children: React.ReactNode;
}

export function AppLayout({ children }: AppLayoutProps) {
  const [location] = useLocation();
  const [collapsed, setCollapsed] = useState(false);

  const navItems = [
    { href: "/", label: "Dashboard", icon: LayoutDashboard },
    { href: "/projects", label: "Projects", icon: Database },
    { href: "/elements", label: "Library", icon: Boxes },
    { href: "/transport", label: "Transport", icon: Truck },
    { href: "/settings", label: "Settings", icon: Settings },
  ];

  return (
    <div className="flex h-screen w-full bg-background text-foreground overflow-hidden font-sans selection:bg-primary/30">
      {/* Sidebar */}
      <aside 
        className={cn(
          "flex-shrink-0 border-r border-border bg-sidebar flex flex-col transition-all duration-300 ease-in-out z-20",
          collapsed ? "w-16" : "w-64"
        )}
      >
        <div className="h-14 flex items-center px-4 border-b border-border justify-between">
          <div className="flex items-center overflow-hidden whitespace-nowrap">
            <HardHat className="w-5 h-5 flex-shrink-0 text-primary" />
            {!collapsed && <span className="font-semibold text-sm tracking-wide ml-3">PrecastOS</span>}
          </div>
          {!collapsed && (
            <Button variant="ghost" size="icon" className="w-6 h-6 text-muted-foreground" onClick={() => setCollapsed(true)}>
              <PanelLeftClose className="w-4 h-4" />
            </Button>
          )}
        </div>

        <div className="p-3">
          {!collapsed && (
            <div className="relative mb-4">
              <Search className="w-4 h-4 absolute left-2.5 top-2.5 text-muted-foreground" />
              <Input 
                placeholder="Search..." 
                className="pl-9 h-9 bg-background/50 border-border/50 text-xs focus-visible:ring-1 focus-visible:ring-primary focus-visible:border-primary transition-all"
              />
            </div>
          )}
          
          <nav className="space-y-1">
            {navItems.map((item) => {
              const isActive = location === item.href || (item.href !== "/" && location.startsWith(item.href));
              return (
                <Link key={item.href} href={item.href}>
                  <div
                    className={cn(
                      "flex items-center px-3 py-2 rounded-md text-sm font-medium transition-all cursor-pointer relative group",
                      isActive
                        ? "bg-primary/10 text-primary"
                        : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                    )}
                    title={collapsed ? item.label : undefined}
                  >
                    <item.icon className={cn("w-4 h-4 flex-shrink-0", collapsed ? "mx-auto" : "mr-3")} />
                    {!collapsed && <span>{item.label}</span>}
                    {isActive && (
                      <span className="absolute left-0 top-1.5 bottom-1.5 w-0.5 bg-primary rounded-r-full" />
                    )}
                  </div>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="mt-auto p-3 border-t border-border">
          {collapsed ? (
            <div className="w-8 h-8 rounded-md bg-accent flex items-center justify-center text-xs font-medium border border-border mx-auto cursor-pointer hover:bg-accent/80 transition-colors">
              JD
            </div>
          ) : (
            <div className="flex items-center px-2 py-2 rounded-md hover:bg-sidebar-accent cursor-pointer transition-colors border border-transparent hover:border-border/50">
              <div className="w-7 h-7 rounded bg-accent flex items-center justify-center text-xs font-medium border border-border mr-3 flex-shrink-0">
                JD
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium truncate">John Doe</p>
                <p className="text-[10px] text-muted-foreground truncate">Struct. Engineer</p>
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden bg-background">
        <header className="h-14 flex items-center justify-between px-6 border-b border-border bg-card/50 backdrop-blur-sm z-10 flex-shrink-0">
          <div className="flex items-center gap-3">
            {collapsed && (
              <Button variant="ghost" size="icon" className="w-8 h-8 text-muted-foreground mr-1" onClick={() => setCollapsed(false)}>
                <PanelLeftOpen className="w-4 h-4" />
              </Button>
            )}
            <div className="flex items-center text-xs text-muted-foreground font-mono">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mr-2 shadow-[0_0_8px_rgba(16,185,129,0.8)]"></span>
              SYS.OK
            </div>
          </div>
          
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" className="w-8 h-8 rounded-full text-muted-foreground hover:text-foreground">
              <Bell className="w-4 h-4" />
            </Button>
          </div>
        </header>
        
        <div className="flex-1 overflow-auto relative">
          {/* Subtle noise/grid background pattern could go here for high-end feel */}
          <div className="absolute inset-0 pointer-events-none opacity-[0.015] bg-[url('data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI4IiBoZWlnaHQ9IjgiPjxyZWN0IHdpZHRoPSI4IiBoZWlnaHQ9IjgiIGZpbGw9IiNmZmYiIGZpbGwtb3BhY2l0eT0iMC4wNCIvPjwvc3ZnPg==')] z-0" />
          
          <div className="container mx-auto p-6 md:p-8 max-w-[1600px] relative z-10 min-h-full">
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}
