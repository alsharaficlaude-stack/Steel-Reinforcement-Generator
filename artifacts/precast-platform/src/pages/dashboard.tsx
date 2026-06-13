import { useGetDashboardStats } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "wouter";
import { 
  Building2, 
  Component, 
  Weight, 
  Container,
  ArrowRight,
  TrendingUp,
  Activity,
  Layers,
  ArrowUpRight
} from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { motion } from "framer-motion";
import { Badge } from "@/components/ui/badge";

export default function Dashboard() {
  const { data: stats, isLoading, error } = useGetDashboardStats();

  if (isLoading) {
    return (
      <div className="space-y-8 animate-in fade-in duration-700">
        <div className="space-y-2">
          <Skeleton className="h-10 w-48" />
          <Skeleton className="h-5 w-72" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {[...Array(4)].map((_, i) => (
            <Card key={i} className="border-border/50 bg-card/50">
              <CardContent className="p-6">
                <Skeleton className="h-12 w-full mb-4" />
                <Skeleton className="h-4 w-2/3" />
              </CardContent>
            </Card>
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Skeleton className="h-[400px] lg:col-span-2 rounded-xl" />
          <Skeleton className="h-[400px] rounded-xl" />
        </div>
      </div>
    );
  }

  if (error || !stats) {
    return (
      <div className="flex flex-col items-center justify-center h-[60vh] text-center">
        <Activity className="w-12 h-12 text-destructive mb-4 opacity-50" />
        <h2 className="text-xl font-semibold mb-2">Failed to load statistics</h2>
        <p className="text-muted-foreground">The dashboard data could not be retrieved.</p>
      </div>
    );
  }

  const chartData = stats.elementsByType.map(t => ({
    name: t.elementType.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()),
    count: t.count
  }));

  const containerVariants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: { staggerChildren: 0.1 }
    }
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 15 },
    show: { opacity: 1, y: 0, transition: { type: "spring" as const, stiffness: 300, damping: 24 } }
  };

  return (
    <motion.div 
      className="space-y-8 pb-10"
      variants={containerVariants}
      initial="hidden"
      animate="show"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-foreground">Overview</h1>
          <p className="text-muted-foreground mt-1 text-sm">System statistics and active engineering metrics.</p>
        </div>
        <div className="flex items-center space-x-2 text-xs text-muted-foreground bg-accent/50 px-3 py-1.5 rounded-full border border-border/50">
          <div className="w-2 h-2 rounded-full bg-primary/70 animate-pulse" />
          Live Data Sync Active
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
        <motion.div variants={itemVariants}>
          <Card className="bg-card/40 backdrop-blur-sm border-border/50 shadow-sm hover:border-primary/30 transition-colors overflow-hidden relative group">
            <div className="absolute top-0 right-0 p-4 opacity-20 group-hover:opacity-40 transition-opacity">
              <Building2 className="h-16 w-16 text-primary" />
            </div>
            <CardContent className="p-6 relative z-10">
              <p className="text-sm font-medium text-muted-foreground mb-1">Total Projects</p>
              <div className="flex items-baseline space-x-2">
                <h3 className="text-4xl font-semibold tracking-tight">{stats.totalProjects}</h3>
              </div>
              <div className="mt-4 flex items-center text-xs">
                <span className="text-emerald-500 font-medium flex items-center bg-emerald-500/10 px-1.5 py-0.5 rounded mr-2">
                  <ArrowUpRight className="h-3 w-3 mr-0.5" /> +2
                </span>
                <span className="text-muted-foreground">active this week</span>
              </div>
            </CardContent>
          </Card>
        </motion.div>
        
        <motion.div variants={itemVariants}>
          <Card className="bg-card/40 backdrop-blur-sm border-border/50 shadow-sm hover:border-primary/30 transition-colors overflow-hidden relative group">
            <div className="absolute top-0 right-0 p-4 opacity-20 group-hover:opacity-40 transition-opacity">
              <Layers className="h-16 w-16 text-primary" />
            </div>
            <CardContent className="p-6 relative z-10">
              <p className="text-sm font-medium text-muted-foreground mb-1">Total Elements</p>
              <div className="flex items-baseline space-x-2">
                <h3 className="text-4xl font-semibold tracking-tight">{stats.totalElements}</h3>
              </div>
              <div className="mt-4 flex items-center text-xs">
                <span className="text-muted-foreground">Detailed structures mapped</span>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div variants={itemVariants}>
          <Card className="bg-card/40 backdrop-blur-sm border-border/50 shadow-sm hover:border-primary/30 transition-colors overflow-hidden relative group">
            <div className="absolute top-0 right-0 p-4 opacity-20 group-hover:opacity-40 transition-opacity">
              <Weight className="h-16 w-16 text-primary" />
            </div>
            <CardContent className="p-6 relative z-10">
              <p className="text-sm font-medium text-muted-foreground mb-1">Total Steel Mass</p>
              <div className="flex items-baseline space-x-2">
                <h3 className="text-4xl font-semibold tracking-tight">{stats.totalSteelWeight.toLocaleString()}</h3>
                <span className="text-sm font-medium text-muted-foreground">kg</span>
              </div>
              <div className="mt-4 flex items-center text-xs">
                <span className="text-muted-foreground">Computed reinforcement</span>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div variants={itemVariants}>
          <Card className="bg-card/40 backdrop-blur-sm border-border/50 shadow-sm hover:border-primary/30 transition-colors overflow-hidden relative group">
            <div className="absolute top-0 right-0 p-4 opacity-20 group-hover:opacity-40 transition-opacity">
              <Container className="h-16 w-16 text-primary" />
            </div>
            <CardContent className="p-6 relative z-10">
              <p className="text-sm font-medium text-muted-foreground mb-1">Concrete Volume</p>
              <div className="flex items-baseline space-x-2">
                <h3 className="text-4xl font-semibold tracking-tight">{stats.totalConcreteVolume.toLocaleString(undefined, {maximumFractionDigits: 1})}</h3>
                <span className="text-sm font-medium text-muted-foreground">m³</span>
              </div>
              <div className="mt-4 flex items-center text-xs">
                <span className="text-muted-foreground">Required casting volume</span>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 md:gap-6">
        <motion.div variants={itemVariants} className="lg:col-span-2">
          <Card className="bg-card/40 border-border/50 shadow-sm h-full">
            <CardHeader className="pb-2 border-b border-border/30">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base font-semibold">Element Topology</CardTitle>
                  <CardDescription>Distribution by structural classification</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="pt-6 h-[320px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 40 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} opacity={0.5} />
                  <XAxis 
                    dataKey="name" 
                    stroke="var(--muted-foreground)" 
                    fontSize={11} 
                    tickLine={false} 
                    axisLine={false}
                    angle={-45}
                    textAnchor="end"
                    dy={15}
                  />
                  <YAxis 
                    stroke="var(--muted-foreground)" 
                    fontSize={11} 
                    tickLine={false} 
                    axisLine={false} 
                    tickFormatter={(value) => `${value}`}
                  />
                  <Tooltip 
                    cursor={{fill: 'var(--accent)', opacity: 0.4}} 
                    contentStyle={{ 
                      backgroundColor: 'var(--popover)', 
                      borderColor: 'var(--border)', 
                      color: 'var(--popover-foreground)',
                      borderRadius: '8px',
                      fontSize: '12px',
                      boxShadow: '0 4px 12px rgba(0,0,0,0.1)'
                    }} 
                  />
                  <Bar dataKey="count" radius={[4, 4, 0, 0]} maxBarSize={40}>
                    {chartData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={`hsl(var(--primary) / ${0.7 + (index % 3) * 0.15})`} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div variants={itemVariants}>
          <Card className="bg-card/40 border-border/50 shadow-sm h-full flex flex-col">
            <CardHeader className="pb-2 border-b border-border/30 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base font-semibold">Recent Projects</CardTitle>
                <CardDescription>Latest active engagements</CardDescription>
              </div>
              <Link href="/projects" className="text-xs text-primary hover:text-primary/80 font-medium flex items-center transition-colors">
                View all
              </Link>
            </CardHeader>
            <CardContent className="pt-4 flex-1 overflow-auto">
              <div className="space-y-3">
                {stats.recentProjects.map((project, i) => (
                  <Link key={project.id} href={`/projects/${project.id}`}>
                    <div className="group p-3 rounded-lg border border-border/50 bg-background/50 hover:bg-accent hover:border-primary/30 transition-all cursor-pointer">
                      <div className="flex justify-between items-start mb-2">
                        <h4 className="font-semibold text-sm group-hover:text-primary transition-colors line-clamp-1 pr-2">{project.name}</h4>
                        <Badge variant="outline" className="bg-background text-[10px] px-1.5 py-0 font-mono text-muted-foreground border-border/60">
                          {project.concreteStandard}
                        </Badge>
                      </div>
                      <div className="flex items-center justify-between text-xs text-muted-foreground mt-2">
                        <div className="flex items-center space-x-2">
                          <span className="font-mono">{project.projectNumber || 'N/A'}</span>
                          <span className="text-border">•</span>
                          <span className="truncate max-w-[100px]">{project.clientName || 'No Client'}</span>
                        </div>
                        <div className="flex items-center text-foreground font-medium">
                          <Component className="w-3 h-3 mr-1 text-muted-foreground" />
                          {project.elementCount}
                        </div>
                      </div>
                    </div>
                  </Link>
                ))}
                {stats.recentProjects.length === 0 && (
                  <div className="text-center py-10 text-muted-foreground text-sm">
                    No active projects.
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>
    </motion.div>
  );
}
