import { useEffect, useRef, useState } from "react";
import { X, UploadCloud } from "lucide-react";
import { send } from "../lib/upload";
import type { Studio } from "./useAlbum";
type Job = {
  file: File;
  inspiration?: import("../lib/model").Kind;
  original: boolean;
  status: string;
  force?: boolean;
  code?: string;
};
export function UploadQueue({ a }: { a: Studio }) {
  const [jobs, set] = useState<Job[]>([]),
    [compact, fold] = useState(false),
    [drag, setDrag] = useState(false),
    running = useRef(false),
    latest = useRef(a);
  latest.current = a;
  function add(files: FileList) {
    fold(false);
    const batch = Array.from(files, (file) => ({
      file,
      original: latest.current.profile,
      inspiration:
        !latest.current.profile && latest.current.section === 2
          ? latest.current.category || ("场景" as const)
          : undefined,
      status: "等待",
    }));
    set((prev) => [...prev.filter((j) => j.status !== "完成"), ...batch]);
  }
  useEffect(() => {
    const job = jobs.find((j) => j.status === "等待");
    if (!job || running.current) return;
    running.current = true;
    function patch(data: Partial<Job>) {
      set((prev) => prev.map((j) => (j === job ? { ...j, ...data } : j)));
    }
    send(job.file, {
      original: job.original,
      inspiration: job.inspiration,
      force: job.force,
    })
      .then((s) => {
        const state = latest.current;
        state.accept(s);
        if (!job.original && state.tab === 2) state.switchTab(0);
        patch({ status: "完成" });
      })
      .catch((e) => {
        patch({ status: e.message, code: e.code || "ERROR" });
        if (e.status === 401) latest.current.report(e);
      })
      .finally(() => {
        running.current = false;
        set((prev) => prev.slice());
      });
  }, [jobs]);
  const done = jobs.filter((j) => j.status === "完成").length;
  useEffect(() => {
    if (!done || done !== jobs.length) return;
    const t = setTimeout(() => set([]), 2400);
    return () => clearTimeout(t);
  }, [done, jobs.length]);
  useEffect(() => {
    let depth = 0;
    function onDrag(e: DragEvent) {
      if (latest.current.section === 1 && !latest.current.profile) return;
      if (!e.dataTransfer?.types.includes("Files") && e.type !== "dragleave")
        return;
      e.preventDefault();
      if (e.type === "dragenter") {
        depth++;
        setDrag(true);
      }
      if (e.type === "dragleave" && --depth <= 0) {
        depth = 0;
        setDrag(false);
      }
      if (e.type === "drop") {
        depth = 0;
        setDrag(false);
        if (e.dataTransfer) add(e.dataTransfer.files);
      }
    }
    const events = ["dragenter", "dragover", "dragleave", "drop"] as const;
    events.forEach((t) => window.addEventListener(t, onDrag));
    return () => events.forEach((t) => window.removeEventListener(t, onDrag));
  }, []);
  const pending = jobs.some((j) => j.status === "等待"),
    mini = compact || done === jobs.length;
  return (
    <>
      <input
        hidden
        type="file"
        ref={a.input}
        multiple
        accept="image/png,image/jpeg,image/webp"
        onChange={(e) => {
          if (e.target.files) add(e.target.files);
          e.target.value = "";
        }}
      />
      {drag && (
        <div className="drop">
          <UploadCloud />
          {a.profile
            ? "松手添加到本人原照"
            : a.section === 2
              ? "松手添加到灵感库"
              : "松手上传至作品集"}
        </div>
      )}
      {!!jobs.length && (
        <section
          className={"queue " + (mini ? "compact" : "")}
          aria-live="polite"
        >
          <div className="row spread">
            <button aria-label="切换上传详情" onClick={() => fold(!compact)}>
              {pending ? "正在上传" : "已上传"} {done} / {jobs.length}
            </button>
            {!pending && (
              <button aria-label="关闭队列" onClick={() => set([])}>
                <X />
              </button>
            )}
          </div>
          <div hidden={mini}>
            <progress value={done} max={jobs.length} />
            {jobs.map((j, i) => (
              <div className="job" key={i}>
                <strong>{j.file.name}</strong> ·{" "}
                {j.status === "等待" &&
                jobs.findIndex((j) => j.status === "等待") === i
                  ? "上传中"
                  : j.status}
                {j.code && j.code !== "DUPLICATE" && (
                  <button
                    onClick={() =>
                      set((prev) =>
                        prev.map((x) =>
                          x === j
                            ? {
                                ...x,
                                status: "等待",
                                code: undefined,
                                force: j.code === "PREVIOUSLY_DELETED",
                              }
                            : x,
                        ),
                      )
                    }
                  >
                    {j.code === "PREVIOUSLY_DELETED" ? "强制重新上传" : "重试"}
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
