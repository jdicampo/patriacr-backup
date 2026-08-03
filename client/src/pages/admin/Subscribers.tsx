import { useState } from "react";
import { Download, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AdminShell } from "@/components/admin/AdminShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { trpc } from "@/lib/trpc";

export default function Subscribers() {
  const [page, setPage] = useState(1);
  const pageSize = 50;
  const utils = trpc.useUtils();

  const { data, isLoading } = trpc.admin.subscribers.useQuery({
    page,
    pageSize,
  });

  const removeSubscriber = trpc.admin.deleteSubscriber.useMutation({
    onSuccess: () => {
      toast.success("Suscriptor eliminado");
      utils.admin.subscribers.invalidate();
      utils.admin.stats.invalidate();
    },
  });

  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const exportCsv = () => {
    if (items.length === 0) {
      toast.error("No hay suscriptores para exportar");
      return;
    }
    const rows = [
      ["correo", "estado", "origen", "fecha"],
      ...items.map(item => [
        item.email,
        item.status,
        item.source ?? "",
        new Date(item.createdAt).toISOString(),
      ]),
    ];
    const csv = rows.map(row => row.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `patriacr-suscriptores-p${page}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AdminShell
      title="Suscriptores del boletín"
      description="Correos capturados por el popup de suscripción y el formulario del pie de página."
      actions={
        <Button variant="outline" size="sm" onClick={exportCsv}>
          <Download />
          Exportar CSV
        </Button>
      }>
      {isLoading ? (
        <div className="flex min-h-[30vh] items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : items.length === 0 ? (
        <p className="border border-dashed border-border bg-background px-6 py-14 text-center text-sm text-muted-foreground">
          Todavía no hay suscriptores registrados.
        </p>
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            {total} {total === 1 ? "suscriptor" : "suscriptores"} en total
          </p>
          <div className="border border-border bg-background">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Correo</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead>Origen</TableHead>
                  <TableHead>Fecha</TableHead>
                  <TableHead className="text-right">Acción</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map(item => (
                  <TableRow key={item.id}>
                    <TableCell className="font-medium">{item.email}</TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          item.status === "active" ? "default" : "secondary"
                        }
                        className="text-[0.65rem]">
                        {item.status === "active" ? "Activo" : "Dado de baja"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {item.source ?? "-"}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {new Date(item.createdAt).toLocaleDateString("es-CR")}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label="Eliminar suscriptor"
                        disabled={removeSubscriber.isPending}
                        onClick={() => removeSubscriber.mutate({ id: item.id })}>
                        <Trash2 className="text-muted-foreground" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground">
                Página {page} de {totalPages}
              </p>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage(current => current - 1)}>
                  Anterior
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage(current => current + 1)}>
                  Siguiente
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </AdminShell>
  );
}
