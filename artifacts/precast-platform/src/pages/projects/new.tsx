import { useEffect } from "react";
import { useCreateProject, useGetSettings, getGetSettingsQueryKey } from "@workspace/api-client-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useLocation } from "wouter";
import { ArrowLeft, Building2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { motion } from "framer-motion";

const formSchema = z.object({
  name: z.string().min(1, "Project name is required"),
  projectNumber: z.string().optional(),
  clientName: z.string().optional(),
  location: z.string().optional(),
  description: z.string().optional(),
  concreteStandard: z.enum(["BS8666", "ACI318", "Eurocode2", "SHOP"]),
});

type FormValues = z.infer<typeof formSchema>;

export default function ProjectNew() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const createProject = useCreateProject();
  const { data: settings } = useGetSettings({
    query: { queryKey: getGetSettingsQueryKey() },
  });

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: "",
      projectNumber: "",
      clientName: "",
      location: "",
      description: "",
      concreteStandard: "BS8666",
    },
  });

  useEffect(() => {
    if (!settings) return;
    if (form.formState.isDirty) return;
    form.setValue("concreteStandard", settings.defaultStandard);
  }, [settings, form]);

  function onSubmit(data: FormValues) {
    createProject.mutate(
      { data },
      {
        onSuccess: (project) => {
          toast({
            title: "Project created",
            description: `Successfully created project ${project.name}.`,
          });
          setLocation(`/projects/${project.id}`);
        },
        onError: () => {
          toast({
            title: "Error",
            description: "Failed to create project. Please try again.",
            variant: "destructive",
          });
        },
      }
    );
  }

  const itemVariants = {
    hidden: { opacity: 0, y: 15 },
    show: { opacity: 1, y: 0, transition: { type: "spring" as const, stiffness: 300, damping: 24 } }
  };

  return (
    <motion.div 
      className="max-w-3xl mx-auto space-y-6 pb-10"
      initial="hidden"
      animate="show"
      variants={itemVariants}
    >
      <div className="flex items-center space-x-4 mb-4">
        <Button variant="ghost" size="icon" onClick={() => setLocation("/projects")} className="hover:bg-accent/50 transition-colors">
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">New Project</h1>
          <p className="text-muted-foreground mt-1 text-sm">Create a new engineering project workspace.</p>
        </div>
      </div>

      <Card className="bg-card/40 backdrop-blur-sm border-border/50 shadow-sm overflow-hidden relative">
        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-primary to-primary/20"></div>
        <CardHeader className="border-b border-border/30 pb-4">
          <CardTitle className="text-lg">Project Details</CardTitle>
          <CardDescription>Enter the primary information for this precast project.</CardDescription>
        </CardHeader>
        <CardContent className="pt-6">
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem className="col-span-full">
                      <FormLabel>Project Name <span className="text-destructive">*</span></FormLabel>
                      <FormControl>
                        <Input placeholder="e.g. Downtown Metro Extension" className="bg-background/50 focus-visible:ring-1 focus-visible:border-border" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="projectNumber"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Project Number</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g. PRJ-2024-001" className="font-mono bg-background/50 focus-visible:ring-1 focus-visible:border-border" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="clientName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Client Name</FormLabel>
                      <FormControl>
                        <div className="relative">
                          <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                          <Input placeholder="Client company..." className="pl-10 bg-background/50 focus-visible:ring-1 focus-visible:border-border" {...field} />
                        </div>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="location"
                  render={({ field }) => (
                    <FormItem className="col-span-full">
                      <FormLabel>Location</FormLabel>
                      <FormControl>
                        <Input placeholder="City, Country" className="bg-background/50 focus-visible:ring-1 focus-visible:border-border" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="concreteStandard"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Concrete Detailing Standard</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl>
                          <SelectTrigger className="bg-background/50 focus-visible:ring-1 focus-visible:border-border">
                            <SelectValue placeholder="Select standard" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="BS8666">BS 8666 (British Standard)</SelectItem>
                          <SelectItem value="ACI318">ACI 318 (American Concrete Institute)</SelectItem>
                          <SelectItem value="Eurocode2">Eurocode 2</SelectItem>
                          <SelectItem value="SHOP">Shop rule (match current/Baniyas sheets)</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormDescription className="text-xs">
                        Determines Bar Bending Schedule shape codes.
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="description"
                  render={({ field }) => (
                    <FormItem className="col-span-full">
                      <FormLabel>Description</FormLabel>
                      <FormControl>
                        <Textarea 
                          placeholder="Brief description of the precast elements scope..." 
                          className="resize-none h-24 bg-background/50 focus-visible:ring-1 focus-visible:border-border"
                          {...field} 
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div className="flex justify-end space-x-3 pt-6 border-t border-border/40">
                <Button type="button" variant="outline" onClick={() => setLocation("/projects")} className="bg-background/50">
                  Cancel
                </Button>
                <Button type="submit" disabled={createProject.isPending} className="font-medium">
                  {createProject.isPending ? "Initializing..." : "Initialize Project"}
                </Button>
              </div>
            </form>
          </Form>
        </CardContent>
      </Card>
    </motion.div>
  );
}
