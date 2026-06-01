import { Link, useLocation } from "wouter";
import { LayoutDashboard, HardHat, Settings, Database, Boxes, Truck, ScanLine } from "lucide-react";
import { cn } from "@/lib/utils";

interface AppLayoutProps {
  children: React.ReactNode;
}

export function AppLayout({ children }: AppLayoutProps) {
  const [location] = useLocation();

  const navItems = [
    { href: "/", label: "Dashboard", icon: LayoutDashboard },
    { href: "/projects", label: "Projects", icon: Database },
    { href: "/elements", label: "Elements Library", icon: Boxes },
    { href: "/transport", label: "Transport Planning", icon: Truck },
    { href: "/drawing-recognition", label: "AI Drawing Recognition", icon: ScanLine },
    { href: "/settings", label: "Settings", icon: Settings },
  ];

  return (
    <div className="flex h-screen w-full bg-background text-foreground overflow-hidden font-sans">
      {/* Sidebar */}
      <aside className="w-64 flex-shrink-0 border-r border-border bg-card flex flex-col">
        <div className="h-16 flex items-center px-6 border-b border-border">
          <HardHat className="w-6 h-6 mr-3 text-primary" />
          <span className="font-bold text-lg tracking-tight">PrecastOS</span>
        </div>
        <nav className="flex-1 py-6 px-4 space-y-2 overflow-y-auto">
          {navItems.map((item) => {
            const isActive = location === item.href || (item.href !== "/" && location.startsWith(item.href));
            return (
              <Link key={item.href} href={item.href}>
                <div
                  className={cn(
                    "flex items-center px-3 py-2.5 rounded-md text-sm font-medium transition-colors cursor-pointer",
                    isActive
                      ? "bg-primary/10 text-primary"
                      : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                  )}
                >
                  <item.icon className="w-5 h-5 mr-3" />
                  {item.label}
                </div>
              </Link>
            );
          })}
        </nav>
        <div className="p-4 border-t border-border">
          <div className="flex items-center px-3 py-2 rounded-md bg-accent/50">
            <div className="w-8 h-8 rounded bg-primary/20 flex items-center justify-center text-primary font-bold mr-3">
              JD
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate">John Doe</p>
              <p className="text-xs text-muted-foreground truncate">Senior Engineer</p>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header className="h-16 flex items-center justify-between px-8 border-b border-border bg-background flex-shrink-0">
          <div className="flex items-center text-sm text-muted-foreground">
            {/* Breadcrumbs could go here */}
            <span>System Status: </span>
            <span className="ml-2 flex items-center text-emerald-500">
              <span className="w-2 h-2 rounded-full bg-emerald-500 mr-2 animate-pulse"></span>
              Online
            </span>
          </div>
        </header>
        <div className="flex-1 overflow-auto bg-background/50">
          <div className="container mx-auto p-8 max-w-7xl">
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}
