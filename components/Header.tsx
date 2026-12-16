import { Aperture, Search, Upload, Sun, Moon, LogOut, X } from "lucide-react";
import { url } from "../lib/media";
import { api } from "../lib/upload";
import type { Studio } from "./useAlbum";
export function Header({ a }: { a: Studio }) {
  return (
    <header className="sticky top-0 backdrop-blur-xl">
      <div className="wrap row">
        <button className="logo" onClick={a.home}>
          <Aperture />
          Lumen
        </button>
        {a.album && (
          <div className="search row">
            <Search />
            <input
              id="search"
              aria-label="搜索"
              placeholder="搜索作品、标签、备注或系列"
              value={a.query}
              onChange={(e) => {
                a.search(e.target.value);
                a.select(null);
              }}
            />
            {a.query ? (
              <button aria-label="清空搜索" onClick={() => a.search("")}>
                <X />
              </button>
            ) : (
              <kbd>/</kbd>
            )}
          </div>
        )}
        <div className="row end">
          {a.album && (
            <button
              className="solid"
              aria-label="上传"
              onClick={() => a.input.current?.click()}
            >
              <Upload />
              <span className="wide">上传</span>
            </button>
          )}
          <button
            aria-label="切换主题"
            onClick={() => {
              localStorage.theme = document.documentElement.classList.toggle(
                "dark",
              )
                ? "dark"
                : "light";
            }}
          >
            <Moon className="moon" />
            <Sun className="sun" />
          </button>
          {a.album && (
            <>
              <button
                aria-label="形象档案"
                className="avatar"
                onClick={() => a.manage(true)}
              >
                {a.cover ? <img src={url(a.cover)} alt="" /> : "L"}
              </button>
              <button
                aria-label="退出"
                onClick={() =>
                  api({ op: "logout" })
                    .then(() => location.reload())
                    .catch(a.report)
                }
              >
                <LogOut />
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
