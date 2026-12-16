import { useMemo } from "react";
import { usePageTitle } from "@/lib/use-page-title";
import { useTaskModal } from "@/contexts/TaskModalContext";
import { coordColor, fmtH, inQueue, relDay, useBoard, type Board } from "@/lib/fila";
import { QueueTrack } from "@/components/fila/QueueTrack";
import { AvatarDisplay } from "@/components/ui/avatar-display";
import { Play } from "@/lib/icons";
import { cn } from "@/lib/utils";

/** Fila de todos os editores, só para ler: ninguém move nada aqui. O editor abre só os jobs dele. */
export default function FilaEquipe() {
  usePageTitle("Fila da equipe");
  const { board, error } = useBoard(true);
  if (error) return <p className="p-6 text-sm text-rose-500">{error}</p>;
  if (!board) return <p className="p-6 text-sm text-[hsl(var(--muted-foreground))]">Carregando a fila da equipe…</p>;
  return <TeamView board={board} />;
}

function TeamView({ board }: { board: Board }) {
  const { openTask } = useTaskModal();
  const mine = (editorId: number | null) => board.role !== "editor" || editorId === board.me;
  // a sua fila primeiro; depois os outros por nome
  const editors = useMemo(() => [...board.editors].sort((a, b) => (a.id === board.me ? -1 : b.id === board.me ? 1 : a.name.localeCompare(b.name))), [board]);

  return (
    <div className="mx-auto flex max-w-[1400px] flex-col gap-6 pb-12">
      <header className="flex flex-col gap-1">
        <h1 className="text-[30px] font-semibold leading-tight tracking-[-0.02em]">Fila da equipe</h1>
        <p className="m-0 text-[13px] text-[hsl(var(--muted-foreground))]">Só para ver. A ordem é dos gestores; os seus jobs aparecem em roxo.</p>
      </header>

      <QueueTrack board={board} me={board.me} onOpen={t => mine(t.editorId) && openTask(t.id)} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {editors.map(ed => {
          const q = board.tasks.filter(t => inQueue(t) && t.editorId === ed.id).sort((a, b) => (a.pos ?? 99) - (b.pos ?? 99));
          const total = q.reduce((m, t) => m + t.est, 0);
          const isMe = ed.id === board.me;
          return (
            <section key={ed.id} className={cn("flex min-w-0 flex-col rounded-2xl bg-[hsl(var(--card))]", isMe && "ring-1 ring-[hsl(var(--primary)/0.5)]")}>
              <header className="flex items-center gap-3 px-5 pb-3 pt-4">
                <AvatarDisplay name={ed.name} avatarUrl={ed.avatarUrl} size={32} className="shadow-none ring-0" />
                <span className="flex min-w-0 flex-col leading-tight">
                  <b className="truncate text-[14px] font-medium">{ed.name}{isMe && <span className="ml-1.5 text-[12px] font-normal text-[hsl(var(--primary))]">você</span>}</b>
                  <span className="text-[11.5px] text-[hsl(var(--muted-foreground))]">
                    {ed.offToday ? `fora hoje: ${ed.offToday}` : q.length ? `${q.length} ${q.length > 1 ? "jobs" : "job"} · ${fmtH(total)} na fila` : "livre"}
                    {ed.late > 0 && <span className="text-rose-400"> · {ed.late} atrasado{ed.late > 1 ? "s" : ""}</span>}
                  </span>
                </span>
              </header>
              {q.length ? <ol className="flex flex-col px-3 pb-3">
                {q.map((t, i) => {
                  const can = mine(t.editorId);
                  const Row = can ? "button" : "div";
                  return (
                    <li key={t.id}>
                      <Row {...(can ? { type: "button" as const, onClick: () => openTask(t.id) } : {})}
                        className={cn("grid w-full grid-cols-[26px_minmax(0,1fr)_auto] items-center gap-2.5 rounded-xl px-2 py-2.5 text-left", can && "hover:bg-[hsl(var(--accent)/0.4)]")}>
                        <span className={cn("grid h-[20px] w-[20px] place-items-center rounded-full font-mono text-[10px]",
                          t.playing ? "bg-emerald-500/15 text-emerald-400" : i === 0 ? "bg-[hsl(var(--foreground)/0.85)] text-[hsl(var(--background))]" : "border border-[hsl(var(--border))] text-[hsl(var(--muted-foreground))]")}>
                          {t.playing ? <Play className="ml-px h-2.5 w-2.5" weight="fill" /> : i + 1}
                        </span>
                        <span className="flex min-w-0 flex-col gap-0.5">
                          <span className="truncate text-[13px] font-medium">{t.title}</span>
                          <span className="flex min-w-0 items-center gap-1.5 text-[11.5px] text-[hsl(var(--muted-foreground))]">
                            <i className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: coordColor(t.coordId) }} />
                            <span className="truncate">{[t.client, fmtH(t.est)].filter(Boolean).join(" · ")}</span>
                          </span>
                        </span>
                        <span className={cn("font-mono text-[11.5px]", t.late ? "text-rose-400" : "text-[hsl(var(--muted-foreground))]")}>{t.promised != null ? relDay(t.promised, board.now) : "—"}</span>
                      </Row>
                    </li>
                  );
                })}
              </ol> : <p className="px-5 pb-5 text-[13px] text-[hsl(var(--muted-foreground))]">Nada na fila.</p>}
            </section>
          );
        })}
      </div>
    </div>
  );
}
