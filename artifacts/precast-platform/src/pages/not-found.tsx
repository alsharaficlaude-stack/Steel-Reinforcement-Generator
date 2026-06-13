import { Card, CardContent } from "@/components/ui/card";
import { AlertTriangle, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link } from "wouter";
import { motion } from "framer-motion";

export default function NotFound() {
  return (
    <div className="min-h-[80vh] w-full flex flex-col items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ type: "spring", stiffness: 300, damping: 24 }}
        className="w-full max-w-md"
      >
        <div className="mb-8 text-center space-y-2">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-destructive/10 mb-4">
            <AlertTriangle className="h-8 w-8 text-destructive" />
          </div>
          <h1 className="text-4xl font-bold tracking-tight text-foreground font-mono">404</h1>
          <p className="text-muted-foreground text-lg">System route not mapped.</p>
        </div>

        <Card className="bg-card/40 backdrop-blur-sm border-border/50 shadow-sm relative overflow-hidden">
          <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-destructive/60 to-destructive/10"></div>
          <CardContent className="pt-6 pb-6 text-center space-y-6">
            <p className="text-sm text-foreground/80">
              The requested address does not match any engineered components or registered paths in the platform hierarchy.
            </p>
            
            <div className="p-3 bg-muted/40 border border-border/40 rounded text-xs font-mono text-muted-foreground break-all text-left">
              ERR_RESOURCE_NOT_FOUND: Unable to resolve route definition.
            </div>

            <div className="pt-2">
              <Link href="/">
                <Button className="w-full gap-2">
                  <ArrowLeft className="w-4 h-4" />
                  Return to Dashboard
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}
