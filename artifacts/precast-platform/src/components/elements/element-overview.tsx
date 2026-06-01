import { Element, useGetMaterialTakeoff, getGetMaterialTakeoffQueryKey } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, Box as BoxGeometry, Cylinder } from "@react-three/drei";
import { useState } from "react";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";

interface Props {
  element: Element;
}

export default function ElementOverview({ element }: Props) {
  const { data: takeoff, isLoading } = useGetMaterialTakeoff(element.id, {
    query: { enabled: !!element.id, queryKey: getGetMaterialTakeoffQueryKey(element.id) }
  });

  const [showConcrete, setShowConcrete] = useState(true);
  const [showReinforcement, setShowReinforcement] = useState(true);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 h-full">
      <div className="xl:col-span-1 space-y-6 flex flex-col">
        <Card className="bg-card border-border flex-shrink-0">
          <CardHeader>
            <CardTitle>Geometry Summary</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-2 gap-4 text-sm">
              {Object.entries(element.dimensions).filter(([_, v]) => v != null).map(([k, v]) => (
                <div key={k}>
                  <dt className="text-muted-foreground capitalize">{k.replace(/([A-Z])/g, ' $1').trim()}</dt>
                  <dd className="font-medium">{String(v)} {typeof v === 'number' ? 'mm' : ''}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>

        <Card className="bg-card border-border flex-1">
          <CardHeader>
            <CardTitle>Material Takeoff</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="space-y-4">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-full" />
              </div>
            ) : takeoff ? (
              <div className="space-y-6">
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <p className="text-muted-foreground">Concrete Volume</p>
                    <p className="font-semibold text-lg">{takeoff.concreteVolume.toFixed(2)} m³</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Concrete Weight</p>
                    <p className="font-semibold text-lg">{takeoff.concreteWeight.toLocaleString()} kg</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Total Steel</p>
                    <p className="font-semibold text-lg">{takeoff.totalSteelWeight.toLocaleString()} kg</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Shipping Wt.</p>
                    <p className="font-semibold text-lg text-primary">{takeoff.shippingWeight.toLocaleString()} kg</p>
                  </div>
                </div>
                
                {takeoff.steelByDiameter.length > 0 && (
                  <div className="pt-4 border-t border-border">
                    <h4 className="text-sm font-medium mb-3">Steel by Diameter</h4>
                    <div className="space-y-2 text-sm">
                      {takeoff.steelByDiameter.map(s => (
                        <div key={s.diameter} className="flex justify-between items-center">
                          <span className="text-muted-foreground">T{s.diameter}</span>
                          <span className="font-medium">{s.totalWeight.toFixed(1)} kg</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No takeoff data available.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="xl:col-span-2">
        <Card className="h-full flex flex-col bg-card border-border overflow-hidden relative">
          <div className="absolute top-4 right-4 z-10 bg-background/80 backdrop-blur-sm p-3 rounded-lg border border-border shadow-sm flex flex-col gap-3">
            <div className="flex items-center justify-between gap-4">
              <Label htmlFor="concrete-toggle" className="text-xs">Concrete</Label>
              <Switch id="concrete-toggle" checked={showConcrete} onCheckedChange={setShowConcrete} />
            </div>
            <div className="flex items-center justify-between gap-4">
              <Label htmlFor="rebar-toggle" className="text-xs">Reinforcement</Label>
              <Switch id="rebar-toggle" checked={showReinforcement} onCheckedChange={setShowReinforcement} />
            </div>
          </div>
          <div className="flex-1 min-h-[400px] bg-slate-900/50">
            <Canvas camera={{ position: [5, 5, 5], fov: 50 }}>
              <ambientLight intensity={0.5} />
              <directionalLight position={[10, 10, 5]} intensity={1} />
              
              {showConcrete && (
                <BoxGeometry args={[3, 1, 2]} position={[0, 0, 0]}>
                  <meshStandardMaterial color="#8892b0" transparent opacity={0.3} roughness={0.7} />
                </BoxGeometry>
              )}

              {showReinforcement && (
                <group>
                  {/* Mock rebars */}
                  <Cylinder args={[0.02, 0.02, 2.9]} position={[0, 0.4, 0.8]} rotation={[0, 0, Math.PI/2]}>
                    <meshStandardMaterial color="#3b82f6" />
                  </Cylinder>
                  <Cylinder args={[0.02, 0.02, 2.9]} position={[0, -0.4, 0.8]} rotation={[0, 0, Math.PI/2]}>
                    <meshStandardMaterial color="#3b82f6" />
                  </Cylinder>
                  <Cylinder args={[0.02, 0.02, 2.9]} position={[0, 0.4, -0.8]} rotation={[0, 0, Math.PI/2]}>
                    <meshStandardMaterial color="#3b82f6" />
                  </Cylinder>
                  <Cylinder args={[0.02, 0.02, 2.9]} position={[0, -0.4, -0.8]} rotation={[0, 0, Math.PI/2]}>
                    <meshStandardMaterial color="#3b82f6" />
                  </Cylinder>
                </group>
              )}
              
              <OrbitControls makeDefault />
              <gridHelper args={[10, 10, '#334155', '#1e293b']} position={[0, -1, 0]} />
            </Canvas>
          </div>
        </Card>
      </div>
    </div>
  );
}
