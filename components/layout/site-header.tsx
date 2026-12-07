import {getTranslations} from "next-intl/server";
import {ArrowUpRight} from "lucide-react";

export async function SiteHeader() {
  const t = await getTranslations("Home");
  return (
    <header className="site-header">
      <a href="#top" aria-label={t("homeLabel")} className="brand"><svg width="28" height="28" viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M16 1c1.8 10.2 4.8 13.2 15 15-10.2 1.8-13.2 4.8-15 15C14.2 20.8 11.2 17.8 1 16 11.2 14.2 14.2 11.2 16 1Z" fill="currentColor" /></svg><span>fandori<span className="brand-period">.</span></span></a>
      <nav aria-label={t("navigation")} className="site-nav"><a href="#idea">{t("navIdea")}</a><a href="#foundation">{t("navFoundation")}</a></nav>
      <a href="#next" className="header-progress">{t("navProgress")}<ArrowUpRight size={14} aria-hidden="true" /></a>
    </header>
  );
}
