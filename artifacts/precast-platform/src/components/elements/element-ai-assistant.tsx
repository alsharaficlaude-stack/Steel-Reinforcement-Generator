import { Element, useAiParseElement, useUpdateElement, useAiValidateDesign, getGetElementQueryKey, AIValidationWarning } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useState } from "react";
import { Bot, Send, Check, AlertCircle, ShieldCheck, AlertTriangle, ShieldAlert } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";

interface Props {
  element: Element;
}

export default function ElementAIAssistant({ element }: Props) {
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<{role: 'user'|'ai', content: string, parsedData?: any, validation?: { valid: boolean; warnings: AIValidationWarning[] }}[]>([
    { role: 'ai', content: "Hi. I'm the engineering AI assistant. You can describe element geometry in natural language and I will extract the parameters for you. Try: 'Make this a 300mm thick solid wall panel, 3m high and 4m long'. You can also run a design-rule check with the Validate Design button below."}
  ]);
  
  const parseAi = useAiParseElement();
  const updateElement = useUpdateElement();
  const validateDesign = useAiValidateDesign();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const handleValidate = () => {
    validateDesign.mutate({ data: { elementId: element.id } }, {
      onSuccess: (result) => {
        const summary = result.valid
          ? "Design check passed — no issues found against BS8666 / EN1992 rules."
          : `Design check found ${result.warnings.length} issue${result.warnings.length === 1 ? "" : "s"} to review.`;
        setMessages(prev => [...prev, { role: 'ai', content: summary, validation: result }]);
      },
      onError: () => {
        setMessages(prev => [...prev, { role: 'ai', content: "Sorry, I couldn't run the design validation. Make sure reinforcement has been generated first." }]);
      }
    });
  };

  const handleSend = () => {
    if (!input.trim()) return;
    
    const userMsg = input;
    setMessages(prev => [...prev, { role: 'user', content: userMsg }]);
    setInput("");
    
    parseAi.mutate({ data: { prompt: userMsg } }, {
      onSuccess: (result) => {
        setMessages(prev => [...prev, { 
          role: 'ai', 
          content: result.explanation,
          parsedData: result
        }]);
      },
      onError: () => {
        setMessages(prev => [...prev, { role: 'ai', content: "Sorry, I encountered an error processing that request." }]);
      }
    });
  };

  const applyData = (data: any) => {
    updateElement.mutate({
      elementId: element.id,
      data: {
        dimensions: { ...element.dimensions, ...data.dimensions },
        concreteGrade: data.concreteGrade || element.concreteGrade,
        cover: data.cover || element.cover,
      } as any
    }, {
      onSuccess: () => {
        toast({ title: "Applied", description: "Element properties updated from AI." });
        queryClient.invalidateQueries({ queryKey: getGetElementQueryKey(element.id) });
      }
    });
  };

  return (
    <Card className="h-full flex flex-col bg-card/40 backdrop-blur-sm border-border/50 shadow-sm overflow-hidden">
      <CardHeader className="border-b border-border/30 py-4 bg-muted/10 shrink-0">
        <CardTitle className="flex items-center text-lg">
          <Bot className="w-5 h-5 mr-2 text-primary" />
          AI Engineering Assistant
        </CardTitle>
      </CardHeader>
      
      <CardContent className="flex-1 p-0 overflow-hidden flex flex-col relative bg-card/50">
        <ScrollArea className="flex-1 p-4 md:p-6">
          <div className="space-y-6">
            <AnimatePresence initial={false}>
              {messages.map((msg, i) => (
                <motion.div 
                  key={i} 
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ type: "spring", stiffness: 400, damping: 24 }}
                  className={`flex gap-3 max-w-[85%] md:max-w-[80%] ${msg.role === 'user' ? 'ml-auto flex-row-reverse' : ''}`}
                >
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 shadow-sm border ${msg.role === 'user' ? 'bg-primary border-primary text-primary-foreground' : 'bg-background border-border text-primary'}`}>
                    {msg.role === 'user' ? <span className="text-xs font-medium">U</span> : <Bot className="w-4 h-4" />}
                  </div>
                  <div className="space-y-3 min-w-0">
                    <div className={`p-4 rounded-xl text-sm leading-relaxed shadow-sm ${msg.role === 'user' ? 'bg-primary text-primary-foreground rounded-tr-sm' : 'bg-background border border-border/60 text-foreground rounded-tl-sm'}`}>
                      {msg.content}
                    </div>
                    
                    {msg.parsedData && (
                      <motion.div 
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        className="p-4 rounded-xl border border-primary/20 bg-primary/5 shadow-sm overflow-hidden"
                      >
                        <div className="flex items-center gap-2 text-primary font-medium mb-3 text-sm">
                          <AlertCircle className="w-4 h-4" /> Extracted Parameters
                        </div>
                        <div className="bg-background/80 rounded-md p-3 mb-4 border border-border/50 overflow-x-auto">
                          <pre className="text-xs font-mono text-muted-foreground m-0">
                            {JSON.stringify(msg.parsedData.dimensions, null, 2)}
                          </pre>
                        </div>
                        <Button size="sm" onClick={() => applyData(msg.parsedData)} className="w-full shadow-sm font-medium">
                          <Check className="w-4 h-4 mr-2" />
                          Apply to Element
                        </Button>
                      </motion.div>
                    )}

                    {msg.validation && (
                      <motion.div 
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        className={`p-4 rounded-xl border shadow-sm overflow-hidden ${msg.validation.valid ? "border-emerald-500/20 bg-emerald-500/5" : "border-amber-500/20 bg-amber-500/5"}`}
                      >
                        <div className={`flex items-center gap-2 font-medium mb-3 text-sm ${msg.validation.valid ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-500"}`}>
                          {msg.validation.valid ? <ShieldCheck className="w-5 h-5 shrink-0" /> : <ShieldAlert className="w-5 h-5 shrink-0" />}
                          Design Validation {msg.validation.valid ? "Passed" : "Warnings"}
                        </div>
                        {msg.validation.warnings.length === 0 ? (
                          <div className="bg-background/80 rounded-md p-3 border border-emerald-500/20">
                            <p className="text-xs font-medium text-emerald-600/80 dark:text-emerald-400/80">All design rules satisfied.</p>
                          </div>
                        ) : (
                          <ul className="space-y-2">
                            {msg.validation.warnings.map((w, wi) => (
                              <li key={wi} className={`flex gap-2 text-xs p-3 rounded-md bg-background/80 border ${w.severity === "error" ? "border-destructive/20" : "border-amber-500/20"}`}>
                                {w.severity === "error" ? (
                                  <ShieldAlert className="w-4 h-4 shrink-0 text-destructive mt-0.5" />
                                ) : (
                                  <AlertTriangle className="w-4 h-4 shrink-0 text-amber-500 mt-0.5" />
                                )}
                                <div className="leading-relaxed">
                                  <span className={`font-semibold uppercase mr-1 text-[10px] tracking-wider ${w.severity === "error" ? "text-destructive" : "text-amber-600 dark:text-amber-500"}`}>
                                    [{w.category}]
                                  </span>
                                  <span className="text-muted-foreground">{w.message}</span>
                                </div>
                              </li>
                            ))}
                          </ul>
                        )}
                      </motion.div>
                    )}
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
            
            {parseAi.isPending && (
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="flex gap-3 max-w-[80%]"
              >
                <div className="w-8 h-8 rounded-full bg-background border border-border text-primary flex items-center justify-center shrink-0 shadow-sm">
                  <Bot className="w-4 h-4" />
                </div>
                <div className="p-4 rounded-xl bg-background border border-border/60 shadow-sm rounded-tl-sm flex items-center h-[52px]">
                  <div className="flex gap-1.5 items-center">
                    <motion.div className="w-1.5 h-1.5 rounded-full bg-primary/60" animate={{ y: [0, -4, 0] }} transition={{ repeat: Infinity, duration: 0.6, delay: 0 }} />
                    <motion.div className="w-1.5 h-1.5 rounded-full bg-primary/60" animate={{ y: [0, -4, 0] }} transition={{ repeat: Infinity, duration: 0.6, delay: 0.2 }} />
                    <motion.div className="w-1.5 h-1.5 rounded-full bg-primary/60" animate={{ y: [0, -4, 0] }} transition={{ repeat: Infinity, duration: 0.6, delay: 0.4 }} />
                  </div>
                </div>
              </motion.div>
            )}
          </div>
        </ScrollArea>
      </CardContent>
      
      <CardFooter className="border-t border-border/30 p-4 bg-background/50 flex-col gap-3 shrink-0">
        <Button
          type="button"
          variant="outline"
          className="w-full shadow-sm bg-background hover:bg-muted/50 border-border/60"
          onClick={handleValidate}
          disabled={validateDesign.isPending}
        >
          <ShieldCheck className={`w-4 h-4 mr-2 text-primary ${validateDesign.isPending ? "animate-pulse" : ""}`} />
          {validateDesign.isPending ? "Validating…" : "Validate Design (BS8666 / EN1992)"}
        </Button>
        <form onSubmit={(e) => { e.preventDefault(); handleSend(); }} className="flex w-full gap-2">
          <Input 
            placeholder="Type 'Create a 400x400 column, 3.5m high'..." 
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={parseAi.isPending}
            className="flex-1 bg-background"
          />
          <Button type="submit" disabled={!input.trim() || parseAi.isPending} className="px-3">
            <Send className="w-4 h-4" />
          </Button>
        </form>
      </CardFooter>
    </Card>
  );
}
