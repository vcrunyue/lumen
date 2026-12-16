"use client";
import { useState } from "react";
import dynamic from "next/dynamic";
import { ArrowRight } from "lucide-react";
import { api } from "../lib/upload";
import { useAlbum } from "../components/useAlbum";
import { Library, Organize } from "../components/Library";
import CreationRoom from "../components/CreationRoom";
import { Header } from "../components/Header";
import { FilterBar } from "../components/FilterBar";
import { HeroBanner } from "../components/HeroBanner";
import { GalleryGrid } from "../components/GalleryGrid";
import { ProfileModal } from "../components/ProfileModal";
import { UploadQueue } from "../components/UploadQueue";
import { Lightbox } from "../components/Lightbox";
const Editor = dynamic(() => import("../components/PhotoEditorModal"));
const Collage = dynamic(() => import("../components/CollageStudioModal"));
export default function Page() {
  const a = useAlbum(),
    [busy, wait] = useState(false),
    purge = a.ask?.[0].deleted;
  return (
    <>
      <Header a={a} />
      <main className="wrap">
        {a.message && <div role="status">{a.message}</div>}
        {a.album === undefined ? (
          <div className="empty">正在打开相册…</div>
        ) : !a.album ? (
          <section className="login">
            <div className="land">
              <span>01 / 01　　THE STILL SERIES</span>
              <i>Afterlight</i>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                wait(true);
                try {
                  await api({
                    op: "login",
                    ...Object.fromEntries(new FormData(e.currentTarget)),
                  });
                  await a.load();
                } catch (err) {
                  a.report(err);
                } finally {
                  wait(false);
                }
              }}
            >
              <small>PRIVATE PHOTO ARCHIVE</small>
              <h1>私人写真馆</h1>
              <label>
                账号
                <input
                  name="user"
                  required
                  autoComplete="username"
                  placeholder="请输入账号"
                />
              </label>
              <label>
                密码
                <input
                  name="password"
                  required
                  type="password"
                  autoComplete="current-password"
                  placeholder="请输入密码"
                />
              </label>
              <label className="row">
                <input name="remember" type="checkbox" defaultChecked />
                保持登录
              </label>
              <button disabled={busy} className="solid">
                {busy ? "正在打开…" : "进入相册"}
                <ArrowRight />
              </button>
            </form>
          </section>
        ) : (
          <>
            {a.section === 0 && <HeroBanner a={a} />}
            <CreationRoom a={a} />
            {a.section !== 1 && (
              <>
                <Library a={a} />
                <FilterBar a={a} />
                <GalleryGrid a={a} />
              </>
            )}
            {(a.menu || a.moving) && <Organize a={a} />}
            <UploadQueue a={a} />
            {a.profile && <ProfileModal a={a} />}
            {a.active && <Lightbox a={a} key={a.active.id} />}
            {a.editor && <Editor a={a} />}
            {a.collage && <Collage a={a} />}
            {a.ask && (
              <div className="shade confirm">
                <section role="alertdialog" className="panel">
                  <h2>
                    {purge ? "永久删除" : "移入回收站"} {a.ask.length} 张照片？
                  </h2>
                  <p>
                    {purge
                      ? "云端原图和缩略图将永久删除，无法撤销。"
                      : "之后可以在回收站恢复。"}
                  </p>
                  <div className="row end">
                    <button onClick={() => a.confirm(undefined)}>取消</button>
                    <button
                      className="danger"
                      disabled={a.saving}
                      onClick={() => a.remove(a.ask!)}
                    >
                      {purge ? "确认永久删除" : "确认删除"}
                    </button>
                  </div>
                </section>
              </div>
            )}
          </>
        )}
      </main>
    </>
  );
}
