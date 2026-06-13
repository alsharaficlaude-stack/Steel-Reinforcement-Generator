import { useEffect, useRef, useState } from "react";
import { useGetSettings, useUpdateSettings, getGetSettingsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Building2, Image as ImageIcon, Ruler, Save, Trash2, Upload, AlertCircle } from "lucide-react";
import { motion } from "framer-motion";
import { Skeleton } from "@/components/ui/skeleton";

const CONCRETE_GRADES = ["C25/30", "C30/37", "C32/40", "C35/45", "C40/50", "C45/55", "C50/60"];
const STEEL_GRADES = ["B500A", "B500B", "B500C", "Grade 60", "Grade 75"];

export default function Settings() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data: settings, isLoading } = useGetSettings({
    query: { queryKey: getGetSettingsQueryKey() },
  });
  const updateSettings = useUpdateSettings();

  const [companyName, setCompanyName] = useState("");
  const [companyLogo, setCompanyLogo] = useState<string | null>(null);
  const [defaultStandard, setDefaultStandard] = useState<"BS8666" | "ACI318" | "Eurocode2" | "SHOP">("BS8666");
  const [defaultConcreteGrade, setDefaultConcreteGrade] = useState("C40/50");
  const [defaultCover, setDefaultCover] = useState(40);
  const [defaultSteelGrade, setDefaultSteelGrade] = useState("B500B");

  useEffect(() => {
    if (settings) {
      setCompanyName(settings.companyName ?? "");
      setCompanyLogo(settings.companyLogo ?? null);
      setDefaultStandard(settings.defaultStandard);
      setDefaultConcreteGrade(settings.defaultConcreteGrade);
      setDefaultCover(settings.defaultCover);
      setDefaultSteelGrade(settings.defaultSteelGrade);
    }
  }, [settings]);

  const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 512 * 1024) {
      toast({ title: "Logo too large", description: "Please use an image under 512 KB.", variant: "destructive" });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setCompanyLogo(reader.result as string);
    reader.readAsDataURL(file);
  };

  const handleSave = () => {
    updateSettings.mutate(
      {
        data: {
          companyName: companyName.trim() || null,
          companyLogo,
          defaultStandard,
          defaultConcreteGrade,
          defaultCover,
          defaultSteelGrade,
        },
      },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getGetSettingsQueryKey() });
          toast({ title: "Settings saved", description: "System preferences have been updated." });
        },
        onError: () => toast({ title: "Error", description: "Failed to save settings.", variant: "destructive" }),
      }
    );
  };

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

  if (isLoading) {
    return (
      <div className="max-w-4xl mx-auto space-y-6 pb-16">
        <div className="flex items-center justify-between">
          <div className="space-y-2">
            <Skeleton className="h-10 w-48" />
            <Skeleton className="h-4 w-96" />
          </div>
          <Skeleton className="h-10 w-32" />
        </div>
        <Skeleton className="h-64 w-full rounded-xl" />
        <Skeleton className="h-80 w-full rounded-xl" />
      </div>
    );
  }

  return (
    <motion.div 
      className="max-w-4xl mx-auto space-y-6 pb-16"
      variants={containerVariants}
      initial="hidden"
      animate="show"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border/50 pb-5">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-foreground">Platform Settings</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Company branding for drawings & reports, and default engineering values.
          </p>
        </div>
        <Button onClick={handleSave} disabled={isLoading || updateSettings.isPending} className="gap-2 shadow-sm font-medium">
          <Save className="h-4 w-4" />
          {updateSettings.isPending ? "Saving..." : "Save Changes"}
        </Button>
      </div>

      {/* Company & branding */}
      <motion.div variants={itemVariants}>
        <Card className="bg-card/40 backdrop-blur-sm border-border/50 shadow-sm overflow-hidden relative">
          <div className="absolute top-0 left-0 w-1 h-full bg-primary/40"></div>
          <CardHeader className="pb-4">
            <CardTitle className="flex items-center gap-2 text-lg">
              <Building2 className="h-5 w-5 text-primary" />
              Company & Branding
            </CardTitle>
            <CardDescription>Shown in the header of Bar Bending Schedules, drawings and reports.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div className="space-y-3">
                <Label htmlFor="companyName" className="text-foreground/80">Organization Name</Label>
                <Input
                  id="companyName"
                  placeholder="e.g. Acme Precast Ltd"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  className="bg-background/50 focus-visible:ring-1 focus-visible:border-border"
                />
                <p className="text-xs text-muted-foreground">This name appears on official exports.</p>
              </div>
              <div className="space-y-3">
                <Label className="text-foreground/80">Corporate Logo</Label>
                <div className="flex items-center gap-4">
                  <div className="h-16 w-16 rounded-lg border border-border/60 bg-background/50 flex items-center justify-center overflow-hidden shrink-0 shadow-sm relative group">
                    {companyLogo ? (
                      <>
                        <img src={companyLogo} alt="Company logo" className="h-full w-full object-contain p-1" />
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                          <Button variant="ghost" size="icon" className="h-8 w-8 text-white hover:bg-transparent" onClick={() => setCompanyLogo(null)}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </>
                    ) : (
                      <ImageIcon className="h-6 w-6 text-muted-foreground/40" />
                    )}
                  </div>
                  <div className="flex flex-col gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleLogoChange}
                    />
                    <Button type="button" variant="outline" size="sm" className="gap-2 bg-background/50 w-full justify-start" onClick={() => fileInputRef.current?.click()}>
                      <Upload className="h-3.5 w-3.5" />
                      Upload Logo
                    </Button>
                    <p className="text-[10px] text-muted-foreground uppercase tracking-wider">PNG or SVG, max 512 KB</p>
                  </div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* Default engineering values */}
      <motion.div variants={itemVariants}>
        <Card className="bg-card/40 backdrop-blur-sm border-border/50 shadow-sm overflow-hidden relative">
          <div className="absolute top-0 left-0 w-1 h-full bg-emerald-500/40"></div>
          <CardHeader className="pb-4">
            <CardTitle className="flex items-center gap-2 text-lg">
              <Ruler className="h-5 w-5 text-emerald-500" />
              Engineering Defaults
            </CardTitle>
            <CardDescription>Pre-fill new projects and elements with these defaults.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div className="space-y-3">
                <Label className="text-foreground/80">Primary Design Standard</Label>
                <Select value={defaultStandard} onValueChange={(v) => setDefaultStandard(v as typeof defaultStandard)}>
                  <SelectTrigger className="bg-background/50 focus-visible:ring-1 focus-visible:border-border">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="BS8666">BS 8666 (British Standard)</SelectItem>
                    <SelectItem value="ACI318">ACI 318 (American Concrete Institute)</SelectItem>
                    <SelectItem value="Eurocode2">Eurocode 2</SelectItem>
                    <SelectItem value="SHOP">Shop rule (match current/Baniyas sheets)</SelectItem>
                  </SelectContent>
                </Select>
                <div className="flex items-start gap-2 mt-2 bg-amber-500/10 text-amber-600/80 p-2.5 rounded text-xs border border-amber-500/20">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <p>Changing this does not affect existing projects, only newly created ones.</p>
                </div>
              </div>
              
              <div className="space-y-3">
                <Label className="text-foreground/80">Default Concrete Grade</Label>
                <Select value={defaultConcreteGrade} onValueChange={setDefaultConcreteGrade}>
                  <SelectTrigger className="bg-background/50 font-mono focus-visible:ring-1 focus-visible:border-border">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CONCRETE_GRADES.map((g) => (
                      <SelectItem key={g} value={g} className="font-mono">{g}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              
              <div className="space-y-3">
                <Label htmlFor="defaultCover" className="text-foreground/80">Default Concrete Cover (mm)</Label>
                <div className="relative">
                  <Input
                    id="defaultCover"
                    type="number"
                    value={defaultCover}
                    onChange={(e) => setDefaultCover(Math.max(0, parseInt(e.target.value, 10) || 0))}
                    className="font-mono bg-background/50 pr-8 focus-visible:ring-1 focus-visible:border-border"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground pointer-events-none">mm</span>
                </div>
              </div>
              
              <div className="space-y-3">
                <Label className="text-foreground/80">Default Steel Grade</Label>
                <Select value={defaultSteelGrade} onValueChange={setDefaultSteelGrade}>
                  <SelectTrigger className="bg-background/50 font-mono focus-visible:ring-1 focus-visible:border-border">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STEEL_GRADES.map((g) => (
                      <SelectItem key={g} value={g} className="font-mono">{g}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>
      </motion.div>
    </motion.div>
  );
}
