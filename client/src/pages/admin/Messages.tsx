import { useState } from "react";
import { Loader2, Mail, MailOpen, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AdminShell } from "@/components/admin/AdminShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";

export default function Messages() {
  const [page, setPage] = useState(1);
  const pageSize = 30;
  const utils = trpc.useUtils();

  const { data, isLoading } = trpc.admin.messages.useQuery({ page, pageSize });

  const refresh = () => {
    utils.admin.messages.invalidate();
    utils.admin.stats.invalidate();
  };

  const markRead = trpc.admin.markMessageRead.useMutation({
    onSuccess: refresh,
  });

  const removeMessage = trpc.admin.deleteMessage.useMutation({
    onSuccess: () => {
      toast.success("Mensaje eliminado");
      refresh();
    },
  });

  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <AdminShell
      title="Mensajes de contacto"
      description="Todo lo que llega por el formulario público queda archivado aquí y se notifica al correo configurado."
      actions={
        <Badge variant="outline">
          {items.filter(item => !item.readAt).length} sin leer
        </Badge>
      }>
      {isLoading ? (
        <div className="flex min-h-[30vh] items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : items.length === 0 ? (
        <p className="border border-dashed border-border bg-background px-6 py-14 text-center text-sm text-muted-foreground">
          No hay mensajes por el momento.
        </p>
      ) : (
        <div className="space-y-4">
          {items.map(item => (
            <article
              key={item.id}
              className="border border-border bg-background p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-serif text-lg font-bold">
                      {item.subject}
                    </h2>
                    {!item.readAt && (
                      <Badge className="text-[0.65rem]">Nuevo</Badge>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {item.name} ·{" "}
                    <a
                      href={`mailto:${item.email}`}
                      className="underline underline-offset-2 hover:text-foreground">
                      {item.email}
                    </a>{" "}
                    · {new Date(item.createdAt).toLocaleString("es-CR")}
                  </p>
                  {item.deliveredTo && (
                    <p className="mt-0.5 text-xs text-muted-foreground/80">
                      Dirigido a: {item.deliveredTo}
                    </p>
                  )}
                </div>
                <div className="flex gap-2">
                  <Button asChild variant="outline" size="sm">
                    <a href={`mailto:${item.email}?subject=Re: ${item.subject}`}>
                      <Mail />
                      Responder
                    </a>
                  </Button>
                  {!item.readAt && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={markRead.isPending}
                      onClick={() => markRead.mutate({ id: item.id })}>
                      <MailOpen />
                      Marcar leído
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Eliminar mensaje"
                    disabled={removeMessage.isPending}
                    onClick={() => removeMessage.mutate({ id: item.id })}>
                    <Trash2 className="text-muted-foreground" />
                  </Button>
                </div>
              </div>
              <p className="mt-3 whitespace-pre-wrap border-t border-border pt-3 text-sm leading-relaxed">
                {item.message}
              </p>
            </article>
          ))}

          {totalPages > 1 && (
            <div className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground">
                Página {page} de {totalPages} · {total} mensajes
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
