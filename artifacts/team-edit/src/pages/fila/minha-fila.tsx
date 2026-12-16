import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import * as DM from "@radix-ui/react-dropdown-menu";
import { ArrowUpRight, Check, ChevronRight, Copy, HandPalm, Lock, Moon, MoreHorizontal, Play, X } from "@/lib/icons";
import { cn } from "@/lib/utils";
import { apiPost } from "@/lib/api";
import { usePageTitle } from "@/lib/use-page-title";
import { useTaskModal } from "@/contexts/TaskModalContext";
import { DAY, coordColor, fmt, fmtH, inQueue, personName, relDay, useBoard, workDelta, workPeriods, type Board, type QTask, type QTrackItem } from "@/lib/fila";
import { Alert, Btn, inputCls, LiveDot } from "@/components/fila/ui";
import { Notices } from "@/components/fila/Notices";
import { AvatarDisplay } from "@/components/ui/avatar-display";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

const BLOCK_REASONS = ["Falta material do cliente", "Aguardando resposta do cliente", "Aguardando a coordenação", "Problema técnico"];

async function run(p: Promise<unknown>, ok?: string) {
  try { const r = await p as { message?: string } | undefined; toast.success(r?.message ?? ok ?? "Feito"); return true; }
  catch (e) { toast.error((e as Error).message); return false; }
}

const p2 = (n: number) => String(n).padStart(2, "0");
const hhmm = (lm: number) => `${p2(Math.floor((lm % DAY) / 60))}:${p2(lm % 60)}`;
/** folga em horas de expediente: "+1h00", "−30min" */
const signed = (m: number) => `${m < 0 ? "−" : "+"}${fmtH(Math.abs(m))}`;

/** Gadget: bloco escuro sem borda, com cabeçalho em caixa-alta. */
function Gadget({ title, right, className, children }: { title?: React.ReactNode; right?: React.ReactNode; className?: string; children: React.ReactNode }) {
  return (
    <section className={cn("flex min-w-0 flex-col rounded-2xl bg-[hsl(var(--card))]", className)}>
      {title != null && (
        <header className="flex h-12 items-center gap-2 px-5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-[hsl(var(--muted-foreground))]">
          {title}<span className="flex-1" />{right}
        </header>
      )}
      <div className="flex min-h-0 flex-1 flex-col px-5 pb-5">{children}</div>
    </section>
  );
}
const Label = ({ children, className, style }: { children: React.ReactNode; className?: string; style?: React.CSSProperties }) =>
  <span className={cn("font-mono text-[10.5px] uppercase tracking-[0.14em] text-[hsl(var(--muted-foreground))]", className)} style={style}>{children}</span>;

/** Tela do editor: só os jobs dele, na ordem dos gestores. Ele faz o 1º; os outros ele só vê. */
export default function MinhaFila() {
  usePageTitle("Minha fila");
  const { board, error, reload } = useBoard();
  if (error) return <p className="p-6 text-sm text-rose-500">{error}</p>;
  if (!board) return <p className="p-6 text-sm text-[hsl(var(--muted-foreground))]">Carregando a fila…</p>;
  return <EditorView board={board} reload={reload} />;
}

function EditorView({ board, reload }: { board: Board; reload: () => void }) {
  const { openTask } = useTaskModal();
  const me = board.me, now = board.now;
  const ed = board.editors.find(e => e.id === me);
  const [sel, setSel] = useState<number | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [other, setOther] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const q = useMemo(() => board.tasks.filter(t => inQueue(t) && t.editorId === me).sort((a, b) => (a.pos ?? 99) - (b.pos ?? 99)), [board, me]);
  const track = useMemo(() => new Map((ed?.track?.items ?? []).map(i => [i.id, i])), [ed]);
  const head = q[0] ?? null;
  const x = q.find(t => t.id === sel) ?? head;
  const waiting = board.tasks.filter(t => t.editorId === me && t.status === "review");
  const blocked = board.tasks.filter(t => t.editorId === me && t.status === "paused");

  // job escolhido saiu da fila (enviado, travado, passou para outro): volta para o atual
  useEffect(() => { if (sel != null && !q.some(t => t.id === sel)) setSel(null); }, [q, sel]);

  /** ações que tiram o 1º da fila: o card sai deslizando e o próximo entra */
  const leave = async (path: string, body: unknown, ok: string) => {
    setLeaving(true);
    await new Promise(r => setTimeout(r, 300));
    const done = await run(apiPost(path, body), ok);
    setLeaving(false);
    if (done) { setSel(null); reload(); }
  };
  const block = (reason: string) => head && leave(`/api/queue/tasks/${head.id}/block`, { reason }, "Marcado como travado");
  const open = (t: QTask) => openTask(t.id, { ids: q.map(j => j.id), label: "Minha fila" });

  return (
    <div className="mx-auto flex max-w-[1400px] flex-col gap-6 pb-12">
      <header className="flex flex-col gap-1">
        <Label>{fmt(now).slice(0, 9)}</Label>
        <h1 className="text-[30px] font-semibold leading-tight tracking-[-0.02em]">Minha fila</h1>
      </header>

      {ed?.offToday && <Alert tone="info" icon={<Moon />} title={`Hoje você está fora: ${ed.offToday}.`} />}

      <div className="grid items-start gap-4 lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-8">
          {x ? <JobCard key={x.id} board={board} t={x} item={track.get(x.id)} isHead={x.id === head?.id} leaving={leaving && x.id === head?.id}
              onOpen={() => open(x)} onPlay={() => run(apiPost(`/api/queue/tasks/${x.id}/play`, {}), "Job em edição").then(ok => ok && reload())}
              onSend={() => setConfirm(true)} onBlock={block} onBlockOther={() => setOther(true)} onBackToHead={() => setSel(null)} />
            : <Gadget title="Agora"><p className="py-10 text-center text-[15px] text-[hsl(var(--muted-foreground))]">Nenhum job na sua fila. Você está livre.</p></Gadget>}
          <QueueList board={board} q={q} track={track} sel={x?.id ?? null} onPick={id => setSel(id === head?.id ? null : id)} />
        </div>

        <div className="flex min-w-0 flex-col gap-4 lg:col-span-4">
          {x && <DeliveryGadget board={board} t={x} item={track.get(x.id)} />}
          {x && <HoursGadget t={x} item={track.get(x.id)} isHead={x.id === head?.id} />}
          <Notices />
          <Gadget title="Com o cliente" right={waiting.length ? <span>{waiting.length}</span> : null}>
            {waiting.length ? <ul className="flex flex-col gap-3">{waiting.map(t => (
              <li key={t.id} className="flex flex-col gap-0.5">
                <button type="button" onClick={() => openTask(t.id)} className="truncate text-left text-[13.5px] font-medium hover:underline">{t.title}</button>
                <span className="text-[11.5px] text-[hsl(var(--muted-foreground))]">enviado {t.sentAt != null ? relDay(t.sentAt, now) : "—"}</span>
              </li>))}</ul>
              : <p className="text-[13px] text-[hsl(var(--muted-foreground))]">Nenhum esperando aprovação.</p>}
          </Gadget>
          {blocked.length > 0 && (
            <Gadget title="Travados" right={<span>{blocked.length}</span>}>
              <ul className="flex flex-col gap-3">{blocked.map(t => (
                <li key={t.id} className="flex flex-col gap-0.5">
                  <button type="button" onClick={() => openTask(t.id)} className="truncate text-left text-[13.5px] font-medium hover:underline">{t.title}</button>
                  <span className="text-[11.5px] text-[hsl(var(--muted-foreground))]">{t.blockReason ?? "—"}{t.blocked?.since != null ? ` · ${relDay(t.blocked.since, now)}` : ""}</span>
                </li>))}</ul>
            </Gadget>
          )}
        </div>
      </div>

      {head && <SendDialog open={confirm} onClose={() => setConfirm(false)} board={board} t={head}
        onConfirm={() => { setConfirm(false); leave(`/api/queue/tasks/${head.id}/send`, {}, "Enviado para aprovação"); }} />}
      {head && <OtherReasonDialog open={other} onClose={() => setOther(false)} onConfirm={r => { setOther(false); block(r); }} />}
    </div>
  );
}

/* ── card do job: o atual (com controles) ou um da fila (só para ver) ── */

function JobCard({ board, t, item, isHead, leaving, onOpen, onPlay, onSend, onBlock, onBlockOther, onBackToHead }: {
  board: Board; t: QTask; item?: QTrackItem; isHead: boolean; leaving: boolean;
  onOpen: () => void; onPlay: () => void; onSend: () => void; onBlock: (r: string) => void; onBlockOther: () => void; onBackToHead: () => void;
}) {
  const coord = board.people.find(p => p.id === t.coordId);
  const followers = t.followerIds.map(id => board.people.find(p => p.id === id)).filter(Boolean) as Board["people"];
  const cap = isHead ? "Agora" : t.pos === 1 ? "Próximo" : "Na fila";
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    if (!t.folderUrl) return;
    try { await navigator.clipboard.writeText(t.folderUrl); setCopied(true); setTimeout(() => setCopied(false), 1800); }
    catch { toast.error("Não deu para copiar"); }
  };

  return (
    <section className={cn("relative flex min-h-[440px] flex-col rounded-2xl bg-[hsl(var(--card))]", leaving ? "mf-out" : "mf-in")}>
      <header className="flex h-[52px] items-center gap-2 pl-7 pr-4 font-mono text-[10.5px] uppercase tracking-[0.14em] text-[hsl(var(--muted-foreground))]">
        <span className={cn(isHead && "text-[hsl(var(--foreground))]")}>{cap}</span>
        <span className="flex-1" />
        <span>{t.code}</span>
        {isHead && <JobMenu onBlock={onBlock} onBlockOther={onBlockOther} onCopy={t.folderUrl ? copy : undefined} />}
      </header>

      <div className="flex flex-1 flex-col gap-7 px-7 pb-7">
        <div className="flex flex-col gap-4">
          <h2 className="m-0 max-w-[720px] text-[36px] font-semibold leading-[1.1] tracking-[-0.03em]">
            <button type="button" onClick={onOpen} title="Abrir detalhes do job"
              className="group text-left underline decoration-[hsl(var(--primary)/0.45)] decoration-2 underline-offset-[7px] transition-colors hover:text-[color-mix(in_srgb,hsl(var(--primary))_35%,white)] hover:decoration-[hsl(var(--primary))]">
              {t.title}
              <ArrowUpRight className="ml-2.5 inline-block h-6 w-6 align-[-2px] text-[hsl(var(--primary))] transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
            </button>
          </h2>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-[13px] text-[hsl(var(--muted-foreground))]">
            {coord && <span className="inline-flex items-center gap-2.5"><AvatarDisplay name={coord.name} avatarUrl={coord.avatarUrl} size={34} className="ring-0 shadow-none" fallbackColor={coordColor(coord.id)} />
              <span className="flex flex-col leading-tight"><b className="text-[13.5px] font-medium text-[hsl(var(--foreground))]">{coord.name.split(" ")[0]}</b>pediu o job</span></span>}
            {followers.length > 0 && <span className="inline-flex items-center gap-2.5">
              <span className="flex">{followers.slice(0, 3).map((p, i) => <AvatarDisplay key={p.id} name={p.name} avatarUrl={p.avatarUrl} size={26} fallbackColor={coordColor(p.id)}
                className="shadow-none ring-2 ring-[hsl(var(--card))]" style={{ marginLeft: i ? -8 : 0 }} />)}</span>
              <span className="flex flex-col leading-tight"><b className="text-[13.5px] font-medium text-[hsl(var(--foreground))]">{followers.map(p => p.name.split(" ")[0]).join(", ")}</b>{followers.length > 1 ? "acompanham" : "acompanha"}</span></span>}
            {t.client && <span className="flex flex-col leading-tight"><b className="text-[13.5px] font-medium text-[hsl(var(--foreground))]">{t.client}</b>cliente</span>}
            {t.revisionCount > 0 && <span className="rounded-full bg-amber-500/12 px-2.5 py-1 text-[12px] font-medium text-amber-400">{t.revisionCount}ª alteração</span>}
          </div>
        </div>

        {(t.change || t.description) && (
          <div className="grid gap-6 sm:grid-cols-2">
            {t.change && <div className="flex flex-col gap-2"><Label className="text-amber-400">Alteração pedida</Label><p className="m-0 line-clamp-5 whitespace-pre-wrap text-[14px] leading-relaxed text-[hsl(var(--foreground)/0.85)]">{t.change}</p></div>}
            {t.description && <div className="flex flex-col gap-2"><Label>Briefing</Label><p className="m-0 line-clamp-5 whitespace-pre-wrap text-[14px] leading-relaxed text-[hsl(var(--foreground)/0.7)]">{t.description}</p></div>}
          </div>
        )}

        {t.folderUrl && (
          <div className="flex min-w-0 items-center gap-3">
            <Label className="shrink-0">Pasta</Label>
            <span className="min-w-0 flex-1 truncate font-mono text-[12.5px] text-[hsl(var(--foreground)/0.75)]" title={t.folderUrl}>{t.folderUrl}</span>
            <button type="button" onClick={copy} className={cn("inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-medium transition-colors",
              copied ? "bg-emerald-500/15 text-emerald-400" : "bg-[hsl(var(--secondary))] text-[hsl(var(--foreground))] hover:bg-[hsl(var(--accent))]")}>
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}{copied ? "Copiado" : "Copiar"}
            </button>
          </div>
        )}

        {isHead ? <HeadControls board={board} t={t} item={item} onPlay={onPlay} onSend={onSend} />
          : <div className="mt-auto flex flex-wrap items-center gap-4 border-t border-[hsl(var(--border)/0.6)] pt-6">
              <span className="grid h-11 w-11 place-items-center rounded-full border border-dashed border-[hsl(var(--border))] text-[hsl(var(--muted-foreground))]"><Lock className="h-4 w-4" /></span>
              <span className="flex flex-col gap-0.5">
                <b className="text-[14px] font-medium">Não é a vez deste job · {(t.pos ?? 0) + 1}º da fila</b>
                <span className="text-[12.5px] text-[hsl(var(--muted-foreground))]">{item ? `Pela fila, você pega ${relDay(item.start, board.now)}.` : "A ordem é dos gestores."}</span>
              </span>
              <span className="flex-1" />
              <Btn v="ghost" onClick={onBackToHead}>Ver o job atual</Btn>
            </div>}
      </div>
    </section>
  );
}

/** ⋯ do card: travar (com o motivo) e copiar a pasta. */
function JobMenu({ onBlock, onBlockOther, onCopy }: { onBlock: (r: string) => void; onBlockOther: () => void; onCopy?: () => void }) {
  const item = "flex h-9 cursor-pointer select-none items-center gap-2.5 rounded-lg px-2.5 text-[13.5px] outline-none data-[highlighted]:bg-[hsl(var(--accent))] data-[state=open]:bg-[hsl(var(--accent))]";
  const panel = "z-50 min-w-[232px] rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--popover))] p-1.5 text-[hsl(var(--popover-foreground))] shadow-[0_16px_40px_rgba(0,0,0,0.5)]";
  return (
    <DM.Root modal={false}>
      <DM.Trigger asChild>
        <button type="button" aria-label="Mais ações" className="ml-1.5 grid h-9 w-9 place-items-center rounded-lg text-[hsl(var(--foreground)/0.8)] hover:bg-[hsl(var(--accent))] data-[state=open]:bg-[hsl(var(--accent))]">
          <MoreHorizontal className="h-5 w-5" weight="bold" />
        </button>
      </DM.Trigger>
      <DM.Portal>
        <DM.Content align="end" sideOffset={4} className={panel}>
          <DM.Sub>
            <DM.SubTrigger className={item}><HandPalm className="h-4 w-4 text-rose-400" /><span className="flex-1">Marcar como travado</span><ChevronRight className="h-3.5 w-3.5 text-[hsl(var(--muted-foreground))]" /></DM.SubTrigger>
            <DM.Portal>
              <DM.SubContent sideOffset={6} className={cn(panel, "w-[260px]")}>
                <Label className="block px-2.5 pb-1.5 pt-2">Por que está travado?</Label>
                {BLOCK_REASONS.map(r => <DM.Item key={r} className={item} onSelect={() => onBlock(r)}>{r}</DM.Item>)}
                <DM.Item className={item} onSelect={onBlockOther}>Outro motivo…</DM.Item>
                <p className="mx-1 mt-1 border-t border-[hsl(var(--border)/0.7)] px-1.5 pb-1 pt-2 text-[11.5px] leading-snug text-[hsl(var(--muted-foreground))]">O job sai da sua fila e o gestor é avisado.</p>
              </DM.SubContent>
            </DM.Portal>
          </DM.Sub>
          {onCopy && <DM.Item className={item} onSelect={onCopy}><Copy className="h-4 w-4 text-[hsl(var(--muted-foreground))]" />Copiar caminho da pasta</DM.Item>}
        </DM.Content>
      </DM.Portal>
    </DM.Root>
  );
}

/** Cronômetro do 1º (horas de expediente desde que virou o 1º) e a ação da vez: Começar, depois Enviar. */
function HeadControls({ board, t, item, onPlay, onSend }: { board: Board; t: QTask; item?: QTrackItem; onPlay: () => void; onSend: () => void }) {
  const secs = useWorkClock(board, (item?.done ?? 0) * 60);
  const on = t.playing;
  const over = Math.max(0, secs / 60 - t.est);
  const clock = `${p2(Math.floor(secs / 3600))}:${p2(Math.floor((secs % 3600) / 60))}:${p2(secs % 60)}`;
  const sub = over > 0 ? `de ${fmtH(t.est)} · passou ${fmtH(over)} das horas` : `de ${fmtH(t.est)}${item ? ` · termina ${relDay(item.end, board.now)}` : ""}`;
  return (
    <div className="mt-auto flex flex-wrap items-center gap-8 border-t border-[hsl(var(--border)/0.6)] px-1 pt-7">
      <div className="flex min-w-0 flex-col gap-2.5">
        <span className={cn("inline-flex items-center gap-2", on ? "text-emerald-400" : "text-[hsl(var(--muted-foreground))]")}>
          {on ? <LiveDot className="h-2 w-2" /> : <span className="h-2 w-2 rounded-full bg-current" />}
          <Label className="text-current">{on ? "Em execução" : "Pronto para começar"}</Label>
        </span>
        <span className={cn("font-mono text-[64px] font-light leading-[0.9] tracking-[-0.04em] tabular-nums", over > 0 ? "text-amber-400" : on ? "text-[hsl(var(--foreground))]" : "text-[hsl(var(--foreground)/0.55)]")}>{clock}</span>
        <span className={cn("font-mono text-[12px]", over > 0 ? "text-amber-400/90" : "text-[hsl(var(--muted-foreground))]")}>{sub}</span>
      </div>
      <span aria-hidden className="w-px self-stretch bg-[hsl(var(--border)/0.6)]" />
      <div className="flex items-center gap-4">
        {on
          ? <button type="button" onClick={onSend} aria-label="Enviar para aprovação" className="mf-round grid h-[72px] w-[72px] place-items-center rounded-full bg-[hsl(var(--primary))] text-white shadow-[0_0_0_4px_hsl(var(--primary)/0.18)]">
              <ArrowUpRight className="h-[26px] w-[26px]" weight="bold" />
            </button>
          : <button type="button" onClick={onPlay} aria-label="Começar o job" className="mf-round grid h-[72px] w-[72px] place-items-center rounded-full bg-[#ececf1] text-[#0b0b0d]">
              <Play className="ml-[3px] h-[26px] w-[26px]" weight="fill" />
            </button>}
        <span className="flex flex-col gap-1">
          <b className="text-[16px] font-semibold">{on ? "Enviar para aprovação" : "Começar"}</b>
          <span className="max-w-[200px] text-[12.5px] leading-snug text-[hsl(var(--muted-foreground))]">{on ? "Quando terminar. O gestor recebe e o próximo sobe." : "Avisa que você pegou este job."}</span>
        </span>
      </div>
    </div>
  );
}

/** segundos de expediente: parte do valor do quadro e anda sozinho enquanto está no expediente do editor */
function useWorkClock(board: Board, base: number) {
  const loaded = useRef(Date.now());
  const [, tick] = useState(0);
  useEffect(() => { loaded.current = Date.now(); }, [board, base]);
  useEffect(() => { const i = setInterval(() => tick(n => n + 1), 1000); return () => clearInterval(i); }, []);
  const passed = Math.floor((Date.now() - loaded.current) / 1000);
  const nowMin = board.now + passed / 60, day = Math.floor(nowMin / DAY), m = nowMin - day * DAY;
  const inWork = workPeriods(board, day, board.me).some(([a, b]) => m >= a && m < b);
  return Math.max(0, Math.floor(base + (inWork ? passed : 0)));
}

/* ── gadgets do job escolhido ── */

function DeliveryGadget({ board, t, item }: { board: Board; t: QTask; item?: QTrackItem }) {
  const slack = item && t.promised != null ? workDelta(board, board.me, item.end, t.promised) : null;
  const tone = t.late ? "text-rose-400" : slack != null && slack < 0 ? "text-amber-400" : "text-emerald-400";
  return (
    <Gadget title="Entrega" right={<span>{t.code}</span>}>
      <div className="flex flex-col gap-1.5">
        <Label>Prazo de entrega</Label>
        <span className={cn("text-[40px] font-semibold leading-none tracking-[-0.03em]", t.late && "text-rose-400")}>{t.promised != null ? relDay(t.promised, board.now) : "—"}</span>
      </div>
      <p className="m-0 mt-4 text-[13px] text-[hsl(var(--muted-foreground))]">
        Estimada <b className="font-medium text-[hsl(var(--foreground)/0.85)]">{item ? relDay(item.end, board.now) : "—"}</b>
        {t.late ? <span className="text-rose-400"> · prazo vencido</span> : slack != null && <span className={tone}> · folga {signed(slack)}</span>}
      </p>
    </Gadget>
  );
}

function HoursGadget({ t, item, isHead }: { t: QTask; item?: QTrackItem; isHead: boolean }) {
  const done = isHead ? item?.done ?? 0 : 0;
  const left = t.est - done;
  return (
    <Gadget title="Horas de edição">
      <div className="flex flex-col gap-1.5">
        <Label>{left < 0 ? "Passou das horas" : "Faltam"}</Label>
        <span className={cn("text-[40px] font-semibold leading-none tracking-[-0.03em]", left < 0 && "text-amber-400")}>{t.est ? fmtH(Math.abs(left)) : "sem horas"}</span>
      </div>
      <p className="m-0 mt-4 text-[13px] text-[hsl(var(--muted-foreground))]">
        Total <b className="font-medium text-[hsl(var(--foreground)/0.85)]">{fmtH(t.est)}</b>{item && <> · termina <b className="font-medium text-[hsl(var(--foreground)/0.85)]">{hhmm(item.end)}</b></>}
      </p>
    </Gadget>
  );
}

/* ── fila: só para ver; clicar abre o job no card ── */

function QueueList({ board, q, track, sel, onPick }: { board: Board; q: QTask[]; track: Map<number, QTrackItem>; sel: number | null; onPick: (id: number) => void }) {
  return (
    <Gadget title="Fila" right={<span className="normal-case tracking-normal">ordem definida pelo gestor</span>}>
      {q.length ? <ol className="-mx-2 flex flex-col">
        {q.map((t, i) => {
          const it = track.get(t.id);
          const slack = it && t.promised != null ? workDelta(board, board.me, it.end, t.promised) : null;
          const coord = board.people.find(p => p.id === t.coordId);
          const picked = sel === t.id;
          return (
            <li key={t.id}>
              <button type="button" onClick={() => onPick(t.id)} aria-current={picked || undefined}
                className={cn("grid w-full grid-cols-[30px_minmax(0,1fr)_auto] items-center gap-3 rounded-xl px-2 py-3 text-left transition-[background,opacity]",
                  picked ? "bg-[hsl(var(--accent)/0.6)]" : "hover:bg-[hsl(var(--accent)/0.35)]", i > 0 && !picked && "opacity-55 hover:opacity-85")}>
                <span className={cn("grid h-[22px] w-[22px] place-items-center rounded-full font-mono text-[10.5px]",
                  t.playing ? "bg-emerald-500/15 text-emerald-400" : i === 0 ? "bg-[hsl(var(--foreground))] text-[hsl(var(--background))]" : "border border-[hsl(var(--border))] text-[hsl(var(--muted-foreground))]")}>
                  {t.playing ? <Play className="ml-px h-2.5 w-2.5" weight="fill" /> : i + 1}
                </span>
                <span className="flex min-w-0 flex-col gap-1">
                  <span className="truncate text-[13.5px] font-medium">{t.title}{i === 0 && <span className={cn("ml-1.5 text-[12px] font-normal", t.playing ? "text-emerald-400" : "text-[hsl(var(--muted-foreground))]")}>· {t.playing ? "em execução" : "agora"}</span>}</span>
                  <span className="flex min-w-0 items-center gap-1.5 text-[11.5px] text-[hsl(var(--muted-foreground))]">
                    {coord && <AvatarDisplay name={coord.name} avatarUrl={coord.avatarUrl} size={16} fallbackColor={coordColor(coord.id)} className="shadow-none ring-0" />}
                    <span className="truncate">{[t.client, fmtH(t.est), t.revisionCount ? `${t.revisionCount}ª alteração` : null].filter(Boolean).join(" · ")}</span>
                  </span>
                </span>
                <span className="flex flex-col items-end gap-0.5 font-mono">
                  <span className={cn("text-[12px]", t.late && "text-rose-400")}>{t.promised != null ? relDay(t.promised, board.now) : "—"}</span>
                  <span className={cn("text-[11px]", t.late ? "text-rose-400" : slack != null && slack < 0 ? "text-amber-400" : "text-[hsl(var(--muted-foreground))]")}>
                    {t.late ? "atrasado" : slack != null ? `folga ${signed(slack)}` : ""}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol> : <p className="text-[13px] text-[hsl(var(--muted-foreground))]">Nada na fila.</p>}
      {q.length > 1 && <p className="m-0 mt-3 text-[11.5px] text-[hsl(var(--muted-foreground))]">Ao enviar ou travar o 1º, o próximo sobe.</p>}
    </Gadget>
  );
}

/* ── diálogos ── */

function SendDialog({ open, onClose, onConfirm, board, t }: { open: boolean; onClose: () => void; onConfirm: () => void; board: Board; t: QTask }) {
  const coord = board.people.find(p => p.id === t.coordId);
  return (
    <Dialog open={open} onOpenChange={v => !v && onClose()}>
      <DialogContent className="max-w-[420px] gap-5 rounded-2xl p-6">
        <DialogTitle className="text-[18px] font-semibold">Enviar para aprovação?</DialogTitle>
        <p className="m-0 text-[13.5px] leading-relaxed text-[hsl(var(--muted-foreground))]">
          <b className="font-medium text-[hsl(var(--foreground))]">{t.title}</b> vai para {coord ? personName(board, coord.id).split(" ")[0] : "o gestor"} aprovar e sai da sua fila. O próximo job sobe.
        </p>
        <div className="flex justify-end gap-2">
          <Btn v="ghost" size="lg" onClick={onClose}>Cancelar</Btn>
          <Btn v="pri" size="lg" onClick={onConfirm} autoFocus>Sim, enviar</Btn>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function OtherReasonDialog({ open, onClose, onConfirm }: { open: boolean; onClose: () => void; onConfirm: (r: string) => void }) {
  const [text, setText] = useState("");
  useEffect(() => { if (open) setText(""); }, [open]);
  return (
    <Dialog open={open} onOpenChange={v => !v && onClose()}>
      <DialogContent className="max-w-[440px] gap-4 rounded-2xl p-6">
        <DialogTitle className="text-[18px] font-semibold">Por que está travado?</DialogTitle>
        <form className="flex flex-col gap-4" onSubmit={e => { e.preventDefault(); if (text.trim()) onConfirm(text.trim()); }}>
          <input autoFocus value={text} onChange={e => setText(e.target.value)} placeholder="Conte o que está impedindo" className={cn(inputCls, "h-10 text-[14px]")} />
          <span className="text-[12px] text-[hsl(var(--muted-foreground))]">O job sai da sua fila e o gestor é avisado.</span>
          <div className="flex justify-end gap-2">
            <Btn v="ghost" size="lg" onClick={onClose}><X className="h-4 w-4" />Cancelar</Btn>
            <Btn v="danger" size="lg" type="submit" disabled={!text.trim()}>Marcar travado</Btn>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
