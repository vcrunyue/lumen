import "./globals.css";
export const metadata = { title: "Lumen · 私人写真馆" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
