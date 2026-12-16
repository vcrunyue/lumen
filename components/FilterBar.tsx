import {
  ArrowDownWideNarrow,
  Layers,
  SquareCheck,
  Trash2,
  Download,
  Grid2X2,
  X,
  RotateCcw,
} from "lucide-react";
import type { Studio } from "./useAlbum";
export function FilterBar({ a }: { a: Studio }) {
  const n = a.chosen.length,
    valid = n >= 2 && n <= 9;
  return (
    <>
      <nav className="row">
        <div className="tabs row">
          {[a.section === 2 ? "全部灵感" : "作品集", "我的收藏", "回收站"].map(
            (t, i) => (
              <button
                key={t}
                aria-pressed={a.tab === i}
                onClick={() => a.switchTab(i)}
              >
                {t}
                <b>{a.groups[i].length}</b>
              </button>
            ),
          )}
        </div>
        <div className="tools row">
          {a.tab === 0 && a.section === 0 && (
            <div className="segments row">
              {["全部", "精修", "拼图"].map((t, i) => (
                <button
                  key={t}
                  aria-pressed={a.type === i}
                  onClick={() => {
                    a.filter(i);
                    a.select(null);
                  }}
                >
                  {t}
                </button>
              ))}
            </div>
          )}
          <button
            title={a.oldest ? "最早优先" : "最新优先"}
            aria-label={a.oldest ? "最早优先" : "最新优先"}
            onClick={() => a.sort(!a.oldest)}
          >
            <ArrowDownWideNarrow
              style={{ transform: a.oldest ? "rotate(180deg)" : "" }}
            />
            <span className="wide">{a.oldest ? "最早优先" : "最新优先"}</span>
          </button>
          <button
            aria-label="按系列折叠"
            title="按系列折叠"
            aria-pressed={a.stack}
            onClick={() => a.group(!a.stack)}
          >
            <Layers />
            <span className="large">按系列折叠</span>
          </button>
          {a.selection ? (
            <button
              className="outline"
              onClick={() => a.select(a.list.map((p) => p.id))}
            >
              全选当前页
            </button>
          ) : (
            <button className="outline" onClick={() => a.select([])}>
              <SquareCheck />
              选择
            </button>
          )}
        </div>
      </nav>
      {a.selection && (
        <aside className="batch row">
          <span>已选 {n}</span>
          {a.tab !== 2 && a.section === 0 && (
            <button disabled={!n} onClick={() => a.moveTo(true)}>
              移动
            </button>
          )}
          {a.tab !== 2 && a.section === 0 && (
            <button
              title={valid ? "拼图" : "请选择 2–9 张照片拼图"}
              onClick={() =>
                valid ? a.compose(a.chosen) : a.tell("请选择 2–9 张照片拼图")
              }
            >
              <Grid2X2 />
              拼图
            </button>
          )}
          <button
            disabled={!n || a.downloading}
            onClick={() => a.exportPhotos(a.chosen)}
          >
            <Download />
            下载
          </button>
          {a.tab === 2 && (
            <button disabled={!n} onClick={() => a.remove(a.chosen, true)}>
              <RotateCcw />
              恢复
            </button>
          )}
          <button
            className="danger"
            disabled={!n}
            onClick={() => a.confirm(a.chosen)}
          >
            <Trash2 />
            {a.tab === 2 ? "永久删除" : "删除"}
          </button>
          <button aria-label="取消选择" onClick={() => a.select(null)}>
            <X />
            <span className="wide">取消选择</span>
          </button>
        </aside>
      )}
    </>
  );
}
