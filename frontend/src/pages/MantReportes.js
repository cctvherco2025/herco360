import React from 'react';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { ActivosEncabezado, useActivosAcceso } from '@/components/activos/ActivosTabs';
import Reportes from '@/components/mantenimiento/Reportes';
import Indicadores from '@/components/mantenimiento/Indicadores';

/* Pestaña Reportes de Activos: indicadores (gráficas del periodo) y reportes
   (cumplimiento, fallas y detalle, en Excel o PDF). Solo para quien planifica. */
export default function MantReportes() {
  const acc = useActivosAcceso();
  return (
    <div className="max-w-[1100px] mx-auto pt-2">
      <ActivosEncabezado actual="reportes" />
      {acc && !acc.planificar ? (
        <p className="rounded-[18px] border bg-card p-8 text-center text-sm text-muted-foreground">
          Los reportes los ve quien administra los mantenimientos.
        </p>
      ) : (
        <Tabs defaultValue="indicadores">
          <TabsList className="rounded-xl mb-4">
            <TabsTrigger value="indicadores" className="rounded-lg" data-testid="reportes-tab-indicadores">Indicadores</TabsTrigger>
            <TabsTrigger value="reportes" className="rounded-lg" data-testid="reportes-tab-reportes">Reportes</TabsTrigger>
          </TabsList>
          <TabsContent value="indicadores"><Indicadores /></TabsContent>
          <TabsContent value="reportes"><Reportes /></TabsContent>
        </Tabs>
      )}
    </div>
  );
}
