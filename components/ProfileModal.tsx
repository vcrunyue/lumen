import { useState } from "react";
import { Plus, X, Check, Trash2 } from "lucide-react";
import { url } from "../lib/media";
import type { Profile } from "../lib/model";
import { useKeys, type Studio } from "./useAlbum";
export function ProfileModal({ a }: { a: Studio }) {
  const [checked, mark] = useState<string[]>([]);
  const s = a.album!,
    [form, set] = useState(s.profile);
  const dirty = (["look", "style", "notes", "protect"] as const).some(
    (k) => form[k] !== s.profile[k],
  );
  function close() {
    if (!dirty || confirm("放弃尚未保存的修改？")) a.manage(false);
  }
  useKeys(
    (e) => {
      if (e.key === "Escape") close();
    },
    !a.viewer && !a.menu && !a.ask && !a.editor,
  );
  function restore(h: Profile) {
    if (h.look && !a.works.some((p) => p.id === h.look)) {
      a.tell("请先从回收站恢复此定妆作品");
      return;
    }
    if (confirm("将历史版本载入表单？保存资料后生效。")) {
      set(h);
      a.tell("已载入版本，请保存资料");
    }
  }
  return (
    <div className="shade">
      <section role="dialog" aria-label="管理形象" className="panel profile">
        <div className="row spread">
          <h2>管理形象</h2>
          <button aria-label="关闭形象" onClick={close}>
            <X />
          </button>
        </div>
        <div className="row spread">
          <h3>本人原照 · {a.originals.length}</h3>
          <button onClick={() => a.input.current?.click()}>
            <Plus />
            添加原照
          </button>
        </div>
        {!a.originals.length && (
          <button className="blank" onClick={() => a.input.current?.click()}>
            点击或拖入清晰的本人原照
          </button>
        )}
        <div className="strip">
          {a.originals.map((p) => (
            <div key={p.id}>
              <button onClick={() => a.open(p, a.originals)}>
                <img src={url(p)} alt={p.title} />
              </button>
              <button
                className="corner sourceMenu"
                aria-label="原照菜单"
                onClick={() => a.options(p)}
              >
                •••
              </button>
              <button
                className="corner"
                aria-label="删除原照"
                onClick={() => a.confirm([p])}
              >
                <Trash2 />
              </button>
            </div>
          ))}
        </div>
        <h3>定妆基准</h3>
        <div className="strip looks">
          <button
            aria-pressed={!form.look}
            onClick={() => set({ ...form, look: "" })}
          >
            取消定妆
          </button>
          {a.works.map((p) => (
            <button
              key={p.id}
              title={p.title}
              aria-pressed={form.look === p.id}
              onClick={() => set({ ...form, look: p.id })}
            >
              <img src={url(p)} alt={p.title} />
              {form.look === p.id && <Check />}
            </button>
          ))}
        </div>
        {(["style", "protect", "notes"] as const).map((k, i) => (
          <label key={k}>
            {["审美风格", "保留特征", "拍摄偏好"][i]}
            <textarea
              rows={i + 1}
              maxLength={4000}
              value={form[k]}
              onChange={(e) => set({ ...form, [k]: e.target.value })}
            />
          </label>
        ))}
        <details>
          <summary>历史版本 · {s.history.length}</summary>
          {checked.length > 0 && (
            <button
              className="danger"
              onClick={async () => {
                if (
                  confirm("删除所选历史配置？当前形象和照片会保留。") &&
                  (await a.update({ op: "forgetProfile", ids: checked }))
                )
                  mark([]);
              }}
            >
              删除所选历史 · {checked.length}
            </button>
          )}
          {s.history.map((h, i) => {
            const look = a.byId(h.look);
            return (
              <div className="history row" key={i}>
                <input
                  type="checkbox"
                  aria-label="选择历史"
                  checked={checked.includes(String(i))}
                  onChange={(e) =>
                    mark(
                      e.target.checked
                        ? [...checked, String(i)]
                        : checked.filter((x) => x !== String(i)),
                    )
                  }
                />
                {look && <img alt="" src={url(look)} />}
                <div>
                  {h.savedAt
                    ? new Date(h.savedAt).toLocaleString()
                    : "早期版本"}
                  <p>{h.style}</p>
                </div>
                <button onClick={() => restore(h)}>恢复此版本</button>
              </div>
            );
          })}
        </details>
        <footer className="row spread">
          <span>{dirty ? "有未保存的修改" : ""}</span>
          <button
            className="solid"
            disabled={!dirty || a.saving}
            onClick={async () => {
              if (await a.update({ op: "profile", ids: [], profile: form })) {
                a.tell("资料已保存");
                a.manage(false);
              }
            }}
          >
            保存资料
          </button>
        </footer>
      </section>
    </div>
  );
}
