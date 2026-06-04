import { Element, useAiParseElement, useUpdateElement, useAiValidateDesign, getGetElementQueryKey, AIValidationWarning } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useState } from "react";
import { Bot, Send, Check, AlertCircle, ShieldCheck, AlertTriangle, ShieldAlert } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";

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
    <Card className="h-full flex flex-col bg-card border-border">
      <CardHeader className="border-b border-border py-4">
        <CardTitle className="flex items-center text-lg">
          <Bot className="w-5 h-5 mr-2 text-primary" />
          AI Engineering Assistant
        </CardTitle>
      </CardHeader>
      
      <CardContent className="flex-1 p-0 overflow-hidden flex flex-col relative">
        <ScrollArea className="flex-1 p-4">
          <div className="space-y-6">
            {messages.map((msg, i) => (
              <div key={i} className={`flex gap-3 max-w-[80%] ${msg.role === 'user' ? 'ml-auto flex-row-reverse' : ''}`}>
                <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${msg.role === 'user' ? 'bg-secondary text-secondary-foreground' : 'bg-primary/20 text-primary'}`}>
                  {msg.role === 'user' ? 'U' : <Bot className="w-4 h-4" />}
                </div>
                <div className="space-y-2">
                  <div className={`p-3 rounded-lg text-sm ${msg.role === 'user' ? 'bg-secondary text-secondary-foreground' : 'bg-muted border border-border'}`}>
                    {msg.content}
                  </div>
                  
                  {msg.parsedData && (
                    <div className="p-4 rounded-lg border border-primary/30 bg-primary/5 text-sm">
                      <div className="flex items-center gap-2 text-primary font-medium mb-2 border-b border-primary/10 pb-2">
                        <AlertCircle className="w-4 h-4" /> Extracted Parameters
                      </div>
                      <pre className="text-xs text-muted-foreground mt-2 mb-4 overflow-x-auto">
                        {JSON.stringify(msg.parsedData.dimensions, null, 2)}
                      </pre>
                      <Button size="sm" onClick={() => applyData(msg.parsedData)} className="w-full">
                        <Check className="w-4 h-4 mr-2" />
                        Apply to Element
                      </Button>
                    </div>
                  )}

                  {msg.validation && (
                    <div className={`p-4 rounded-lg border text-sm ${msg.validation.valid ? "border-green-500/30 bg-green-500/5" : "border-amber-500/30 bg-amber-500/5"}`}>
                      <div className={`flex items-center gap-2 font-medium mb-2 border-b pb-2 ${msg.validation.valid ? "text-green-600 border-green-500/10" : "text-amber-600 border-amber-500/10"}`}>
                        {msg.validation.valid ? <ShieldCheck className="w-4 h-4" /> : <ShieldAlert className="w-4 h-4" />}
                        Design Validation {msg.validation.valid ? "Passed" : "Warnings"}
                      </div>
                      {msg.validation.warnings.length === 0 ? (
                        <p className="text-xs text-muted-foreground">All design rules satisfied.</p>
                      ) : (
                        <ul className="space-y-2">
                          {msg.validation.warnings.map((w, wi) => (
                            <li key={wi} className="flex gap-2 text-xs">
                              {w.severity === "error" ? (
                                <ShieldAlert className="w-4 h-4 shrink-0 text-destructive" />
                              ) : (
                                <AlertTriangle className="w-4 h-4 shrink-0 text-amber-500" />
                              )}
                              <span>
                                <span className={`font-semibold uppercase mr-1 ${w.severity === "error" ? "text-destructive" : "text-amber-600"}`}>
                                  [{w.category}]
                                </span>
                                {w.message}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {parseAi.isPending && (
              <div className="flex gap-3">
                <div className="w-8 h-8 rounded-full bg-primary/20 text-primary flex items-center justify-center">
                  <Bot className="w-4 h-4 animate-pulse" />
                </div>
                <div className="p-3 rounded-lg bg-muted text-sm flex gap-1 items-center">
                  <span className="w-1.5 h-1.5 rounded-full bg-primary animate-bounce"></span>
                  <span className="w-1.5 h-1.5 rounded-full bg-primary animate-bounce" style={{animationDelay: '0.2s'}}></span>
                  <span className="w-1.5 h-1.5 rounded-full bg-primary animate-bounce" style={{animationDelay: '0.4s'}}></span>
                </div>
              </div>
            )}
          </div>
        </ScrollArea>
      </CardContent>
      
      <CardFooter className="border-t border-border p-4 bg-muted/20 flex-col gap-2 items-stretch">
        <Button
          type="button"
          variant="outline"
          className="w-full"
          onClick={handleValidate}
          disabled={validateDesign.isPending}
        >
          <ShieldCheck className={`w-4 h-4 mr-2 ${validateDesign.isPending ? "animate-pulse" : ""}`} />
          {validateDesign.isPending ? "Validating…" : "Validate Design (BS8666 / EN1992)"}
        </Button>
        <form onSubmit={(e) => { e.preventDefault(); handleSend(); }} className="flex w-full gap-2">
          <Input 
            placeholder="Type 'Create a 400x400 column, 3.5m high'..." 
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={parseAi.isPending}
            className="flex-1"
          />
          <Button type="submit" disabled={!input.trim() || parseAi.isPending}>
            <Send className="w-4 h-4" />
          </Button>
        </form>
      </CardFooter>
    </Card>
  );
}
