import { useEffect, useRef, useState } from "react";
import { useGetSettings, useUpdateSettings, getGetSettingsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Building2, Image as ImageIcon, Ruler, Save, Trash2, Upload } from "lucide-react";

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
  const [defaultStandard, setDefaultStandard] = useState<"BS8666" | "ACI318" | "Eurocode2">("BS8666");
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
          toast({ title: "Settings saved" });
        },
        onError: () => toast({ title: "Error", description: "Failed to save settings.", variant: "destructive" }),
      }
    );
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-16">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">Settings</h1>
          <p className="text-muted-foreground mt-1">
            Company branding for drawings &amp; reports, and default engineering values for new work.
          </p>
        </div>
        <Button onClick={handleSave} disabled={isLoading || updateSettings.isPending} className="gap-2">
          <Save className="h-4 w-4" />
          {updateSettings.isPending ? "Saving…" : "Save Changes"}
        </Button>
      </div>

      {/* Company & branding */}
      <Card className="bg-card border-border">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Building2 className="h-5 w-5 text-primary" />
            Company &amp; Branding
          </CardTitle>
          <CardDescription>Shown in the header of Bar Bending Schedules, drawings and reports.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <Label htmlFor="companyName">Company Name</Label>
              <Input
                id="companyName"
                placeholder="e.g. Acme Precast Ltd"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Company Logo</Label>
              <div className="flex items-center gap-3">
                <div className="h-16 w-16 rounded-md border border-border bg-muted/30 flex items-center justify-center overflow-hidden shrink-0">
                  {companyLogo ? (
                    <img src={companyLogo} alt="Company logo" className="h-full w-full object-contain" />
                  ) : (
                    <ImageIcon className="h-6 w-6 text-muted-foreground" />
                  )}
                </div>
                <div className="flex gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleLogoChange}
                  />
                  <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => fileInputRef.current?.click()}>
                    <Upload className="h-3.5 w-3.5" />
                    Upload
                  </Button>
                  {companyLogo && (
                    <Button type="button" variant="ghost" size="sm" className="gap-1.5 text-destructive hover:text-destructive" onClick={() => setCompanyLogo(null)}>
                      <Trash2 className="h-3.5 w-3.5" />
                      Remove
                    </Button>
                  )}
                </div>
              </div>
              <p className="text-xs text-muted-foreground">PNG or SVG, under 512 KB.</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Default engineering values */}
      <Card className="bg-card border-border">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Ruler className="h-5 w-5 text-primary" />
            Default Engineering Values
          </CardTitle>
          <CardDescription>Pre-fill new projects and elements with these defaults.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <Label>Design Standard</Label>
              <Select value={defaultStandard} onValueChange={(v) => setDefaultStandard(v as typeof defaultStandard)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="BS8666">BS 8666 (British Standard)</SelectItem>
                  <SelectItem value="ACI318">ACI 318 (American Concrete Institute)</SelectItem>
                  <SelectItem value="Eurocode2">Eurocode 2</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Concrete Grade</Label>
              <Select value={defaultConcreteGrade} onValueChange={setDefaultConcreteGrade}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {CONCRETE_GRADES.map((g) => (
                    <SelectItem key={g} value={g}>{g}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="defaultCover">Concrete Cover (mm)</Label>
              <Input
                id="defaultCover"
                type="number"
                value={defaultCover}
                onChange={(e) => setDefaultCover(Math.max(0, parseInt(e.target.value, 10) || 0))}
              />
            </div>
            <div className="space-y-2">
              <Label>Steel Grade</Label>
              <Select value={defaultSteelGrade} onValueChange={setDefaultSteelGrade}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {STEEL_GRADES.map((g) => (
                    <SelectItem key={g} value={g}>{g}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
