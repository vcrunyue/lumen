import { useState, useRef, useEffect } from "react";
import {
  Plus,
  X,
  Trash2,
  Heart,
  Download,
  SlidersHorizontal,
  Columns2,
  ImagePlus,
  ArrowUp,
  ArrowUpRight,
  GalleryVerticalEnd,
} from "lucide-react";
import type { Studio } from "./useAlbum";
import { api, send } from "../lib/upload";
import { kinds } from "../lib/model";
import { url } from "../lib/media";
import { busy, labels, type Queue, type Job } from "../lib/creation";
const defaults = [45, 75, 60, 70];
const blank = ["", "", ""];
const waiting = (j: Job) => busy(j) || j.status === "waiting";
const request = (action: string, data: object = {}) =>
  api({ op: "studio", action, ...data });
export default function CreationRoom({ a }: { a: Studio }) {
  const [q, set] = useState<Queue>({ jobs: [], paused: false, seen: 0 }),
    [thread, focus] = useState(""),
    [parent, base] = useState(""),
    [refs, update] = useState(blank),
    [strength, tune] = useState(defaults),
    [text, type] = useState(""),
    [picker, pick] = useState(-1),
    [target, aim] = useState(0),
    [sending, lock] = useState(false),
    [count, quantity] = useState(1),
    [remove, mark] = useState<string[]>([]),
    [offline, fail] = useState(false);
  const resumeOnce = useRef(true);
  const refreshed = useRef(new Set<string>());
  const file = useRef<HTMLInputElement>(null),
    token = useRef(0),
    draft = useRef<HTMLTextAreaElement>(null);
  const jobs = q.jobs.filter((x) => x.thread === thread),
    current = jobs.at(-1),
    active = jobs.some(waiting),
    threads = [...new Set(q.jobs.map((j) => j.thread))].reverse();
  const latest = jobs.findLast((j) => j.result),
    work = a.byId(parent || latest?.result || "");
  const scene = refs.map((id) => a.inspirations.find((p) => p.id === id));
  const missing = refs.some((id, i) => id && !scene[i]);
  function resume(j?: Job) {
    resumeOnce.current = false;
    focus(j?.thread || "");
    base(j && waiting(j) ? "" : j?.result || j?.parent || "");
    update(j?.refs || blank);
    tune(j?.strength || defaults);
    type("");
    quantity(1);
  }
  function choose(i: number, id: string) {
    resumeOnce.current = false;
    update((prev) => prev.map((value, k) => (i === k ? id : value)));
    if (i === 1)
      tune((prev) => prev.map((v, k) => (k === 2 ? (id ? 90 : 60) : v)));
    pick(-1);
  }
  useEffect(() => {
    if (a.reference) {
      choose(kinds.indexOf(a.reference.inspiration!), a.reference.id);
      a.pick(undefined);
    }
  }, [a.reference]);
  async function change(action: string, data: object) {
    if (sending) return;
    lock(true);
    const id = ++token.current;
    try {
      const next = await request(action, data);
      if (token.current === id) {
        set(next);
        fail(false);
        if (action === "submit" || action === "retry") {
          resumeOnce.current = false;
          focus(next.thread || thread);
          base("");
          type("");
          quantity(1);
        }
        if (action === "forget") {
          if (remove.includes(thread)) resume();
          mark([]);
        }
      }
    } catch (e) {
      a.report(e);
    } finally {
      lock(false);
    }
  }
  useEffect(() => {
    if (a.section !== 1 || sending) return;
    let stopped = false,
      timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      const id = ++token.current;
      let delay = 45000;
      try {
        const next: Queue = await request("list");
        if (stopped || id !== token.current) return;
        if (next.jobs.some(waiting)) delay = 6500;
        if (resumeOnce.current) {
          resumeOnce.current = false;
          const pending = next.jobs.findLast(waiting);
          if (
            pending &&
            !thread &&
            !draft.current?.value &&
            !refs.some(Boolean)
          )
            resume(pending);
        }
        set(next);
        fail(false);
        const fresh = next.jobs.filter(
          (j) =>
            j.result && !a.byId(j.result) && !refreshed.current.has(j.result),
        );
        if (fresh.length) {
          await a.load();
          for (const j of fresh) refreshed.current.add(j.result!);
        }
      } catch {
        if (!stopped) fail(true);
      }
      if (!stopped) timer = setTimeout(refresh, delay);
    }
    refresh();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [a.section, sending, a.album?.revision]);
  async function upload(f: File, i: number) {
    if (!f || sending) return;
    lock(true);
    try {
      let next;
      try {
        next = await send(f, { inspiration: kinds[i] });
      } catch (e) {
        if (
          (e as { code?: string }).code !== "PREVIOUSLY_DELETED" ||
          !confirm("该图片曾被永久删除，重新上传？")
        )
          throw e;
        next = await send(f, { inspiration: kinds[i], force: true });
      }
      a.accept(next);
      choose(i, next.inspirations![0].id);
    } catch (e) {
      a.report(e);
    } finally {
      lock(false);
    }
  }
  useEffect(() => {
    if (a.section !== 1 || a.viewer || a.editor || a.profile) return;
    function paste(e: ClipboardEvent) {
      const f = e.clipboardData?.files[0];
      if (f) {
        e.preventDefault();
        upload(f, target);
      }
    }
    window.addEventListener("paste", paste);
    return () => window.removeEventListener("paste", paste);
  }, [target, a.section, sending, a.viewer, a.editor, a.profile]);
  function submit() {
    if (missing) return a.tell("参考图已移除，请重新选择或清空对应位置");
    if (!a.originals.length) {
      a.tell("请先添加本人原照");
      a.manage(true);
      return;
    }
    if (!refs.some(Boolean) && !text.trim() && !work)
      return a.tell("请先添加参考图或描述");
    if ((parent || latest?.result) && (!work || work.deleted))
      return a.tell("上一版已移除，请另选作品或新建创作");
    const more = text.match(/再来\s*([二两三四234])\s*张/);
    const total = more
      ? Number(more[1]) ||
        ({ 二: 2, 两: 2, 三: 3, 四: 4 } as Record<string, number>)[more[1]]
      : count;
    if (
      total > 1 &&
      !confirm("使用电脑上的 Codex 生成 " + total + " 张写真？将消耗现有额度。")
    )
      return;
    const previous = /回到上一版|退回上一版/.test(text);
    const source = previous
      ? jobs.find((j) => j.result === work?.parent && j.result)
      : undefined;
    if (previous && !source)
      return a.tell("没有可回退的版本，请从对话里选择「从这版改」");
    const nextStrength = /背景太像|环境太像/.test(text)
      ? strength.map((v, i) => (i ? v : Math.max(0, v - 25)))
      : strength;
    tune(nextStrength);
    change("submit", {
      request: {
        prompt: text,
        refs,
        strength: nextStrength,
        thread,
        parent: source?.result || work?.id,
        total,
      },
    });
  }
  const online = Date.now() - q.seen < 80 * 60000 && !q.paused;
  return (
    <section className="creation" hidden={a.section !== 1}>
      <div className="roomTop row">
        <h1>创作室</h1>
        <small className={online ? "online" : ""}>
          {offline
            ? "连接中断"
            : q.paused
              ? "助手已暂停"
              : online
                ? "上次在线 " +
                  new Date(q.seen).toLocaleTimeString("zh-CN", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })
                : "等待电脑上线"}
        </small>
        <button
          className="end outline"
          disabled={sending}
          onClick={() => resume()}
        >
          <Plus />
          新建创作
        </button>
      </div>
      {threads.length > 0 && (
        <details className="sessions">
          <summary>创作对话 · {threads.length}</summary>
          {threads.map((id) => {
            const group = q.jobs.filter((j) => j.thread === id),
              last = group.at(-1)!;
            return (
              <div className="row" key={id}>
                <input
                  aria-label="选择对话"
                  type="checkbox"
                  disabled={group.some(waiting)}
                  checked={remove.includes(id)}
                  onChange={(e) =>
                    mark(
                      e.target.checked
                        ? [...remove, id]
                        : remove.filter((x) => x !== id),
                    )
                  }
                />
                <button
                  disabled={sending}
                  aria-pressed={id === thread}
                  onClick={() => resume(last)}
                >
                  {group[0].prompt || "参考图创作"}
                </button>
                <small>{labels[last.status]}</small>
              </div>
            );
          })}
          {!!remove.length && (
            <button
              className="danger"
              onClick={() => {
                if (confirm("删除所选对话？保留所有作品和灵感。"))
                  change("forget", { ids: remove });
              }}
            >
              <Trash2 />
              删除对话
            </button>
          )}
        </details>
      )}
      <div className="columns4">
        <section className="roomLeft">
          <div className="row spread">
            <h2>创作参考</h2>
            <button onClick={() => a.manage(true)}>
              {a.album?.profile.look ? "已选定妆" : "本人原照"} ·{" "}
              {a.originals.length}
              <ArrowUpRight />
            </button>
          </div>
          <input
            ref={file}
            type="file"
            accept="image/png,image/webp,image/jpeg"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) upload(f, target);
              e.target.value = "";
            }}
          />
          <div className="sources">
            {kinds.map((kind, i) => (
              <div
                key={kind}
                className={"slot slot" + i + (i === target ? " target" : "")}
                onMouseEnter={() => aim(i)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  upload(e.dataTransfer.files[0], i);
                }}
              >
                <button
                  aria-label={"上传" + kind}
                  className="pickImage"
                  disabled={sending}
                  onFocus={() => aim(i)}
                  onClick={() => {
                    aim(i);
                    file.current?.click();
                  }}
                >
                  {scene[i] ? (
                    <img src={url(scene[i]!)} alt={kind} />
                  ) : (
                    <>
                      <ImagePlus />
                      <strong>{refs[i] ? "素材已移除" : kind + "参考"}</strong>
                      {!i && <small>点击上传 · 拖入或粘贴照片</small>}
                    </>
                  )}
                </button>
                {refs[i] && (
                  <button
                    className="corner"
                    aria-label={"移除" + kind}
                    onClick={() => choose(i, "")}
                  >
                    <X />
                  </button>
                )}
                <button
                  className="from"
                  aria-label={"从灵感库选择" + kind}
                  onClick={() => pick(i)}
                >
                  <GalleryVerticalEnd />
                  {scene[i] ? kind : "灵感库"}
                </button>
              </div>
            ))}
          </div>
          <details className="levels">
            <summary>参考程度</summary>
            {["环境", "构图", "穿搭", "动作"].map((k, i) => (
              <label key={k} className="slider">
                {k}
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={strength[i]}
                  onChange={(e) =>
                    tune(
                      strength.map((v, j) => (i === j ? +e.target.value : v)),
                    )
                  }
                />
                <output>{strength[i]}%</output>
              </label>
            ))}
            <small>数值用于指导构图与风格，不代表实际相似度。</small>
            <button onClick={() => tune([45, 75, refs[1] ? 90 : 60, 70])}>
              恢复推荐值
            </button>
          </details>
        </section>
        <section className="roomRight">
          <div className="row spread">
            <h2>创作结果</h2>
            <small>{work && !work.deleted ? work.title : ""}</small>
          </div>
          <div className="result">
            {work && !work.deleted ? (
              <button onClick={() => a.open(work, a.works)}>
                <img alt={work.title} src={url(work)} />
              </button>
            ) : (
              <div className="paperMark">
                <span>L</span>
                <p>{active ? "" : "你的写真将在这里呈现"}</p>
              </div>
            )}
            {current && active && (
              <div className="jobState">
                {jobs.filter(waiting).map((j) => (
                  <div className="row" key={j.id}>
                    {j.position} / {j.total}　
                    {j.status === "waiting" && !online
                      ? "等待电脑上线"
                      : labels[j.status]}
                    {j.status === "waiting" && (
                      <button onClick={() => change("cancel", { ids: [j.id] })}>
                        取消
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
          {work && !work.deleted && (
            <div className="row resultActions">
              <button
                onClick={() => a.update({ op: "favorite", ids: [work.id] })}
              >
                <Heart fill={work.favorite ? "currentColor" : "none"} />
                收藏
              </button>
              <button onClick={() => a.exportPhotos([work])}>
                <Download />
                下载
              </button>
              <button onClick={() => a.edit(work)}>
                <SlidersHorizontal />
                精修
              </button>
              <button
                onClick={() => {
                  a.view({
                    id: work.id,
                    ids: a.works.map((p) => p.id),
                    compare: true,
                  });
                }}
              >
                <Columns2 />
                对比
              </button>
            </div>
          )}
          <div className="conversation">
            {jobs.map((j) => {
              const p = a.byId(j.result || "");
              return (
                <div className="turn row" key={j.id}>
                  {p && !p.deleted && <img alt="" src={url(p)} />}
                  <div>
                    {j.prompt || "参考图创作"}
                    <small>{j.error || labels[j.status]}</small>
                  </div>
                  {j.status === "failed" && (
                    <button
                      disabled={sending || active}
                      onClick={() => {
                        if (confirm("确定重新生成？可能再次消耗额度。"))
                          change("retry", { ids: [j.id] });
                      }}
                    >
                      重试
                    </button>
                  )}
                  {p && !p.deleted && (
                    <button
                      aria-pressed={work?.id === p.id}
                      onClick={() => {
                        resume(j);
                        draft.current?.focus();
                      }}
                    >
                      从这版改
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          <div className="composer">
            <textarea
              ref={draft}
              aria-label="创作描述"
              value={text}
              rows={3}
              maxLength={1800}
              placeholder={
                work
                  ? "描述希望修改的地方…"
                  : "描述你想拍的照片，或直接使用参考图…"
              }
              onChange={(e) => type(e.target.value)}
            />
            <div className="row spread">
              <select
                aria-label="出片数量"
                value={count}
                onChange={(e) => quantity(+e.target.value)}
              >
                {[1, 2, 3, 4].map((n) => (
                  <option value={n} key={n}>
                    {n} 张
                  </option>
                ))}
              </select>
              <button
                className="solid"
                disabled={sending || active}
                onClick={submit}
              >
                {work ? "继续修改" : "生成写真"}
                <ArrowUp />
              </button>
            </div>
          </div>
        </section>
      </div>
      {picker >= 0 && (
        <div className="shade">
          <section className="panel">
            <div className="row spread">
              <h2>选择{kinds[picker]}参考</h2>
              <button onClick={() => pick(-1)}>
                <X />
              </button>
            </div>
            <div className="chooseRef">
              {[...a.inspirations]
                .sort(
                  (p, q) =>
                    Number(q.inspiration === kinds[picker]) -
                    Number(p.inspiration === kinds[picker]),
                )
                .map((p) => (
                  <button key={p.id} onClick={() => choose(picker, p.id)}>
                    <img src={url(p)} alt={p.title} />
                    {p.title}
                  </button>
                ))}
            </div>
            {!a.inspirations.length && <p>还没有参考素材，可直接上传。</p>}
          </section>
        </div>
      )}
    </section>
  );
}
