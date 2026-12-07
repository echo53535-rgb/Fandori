import Link from "next/link";
import {getTranslations} from "next-intl/server";
import {ArrowDownRight, ArrowUpRight} from "lucide-react";
import {SiteHeader} from "@/components/layout/site-header";
import {SiteFooter} from "@/components/layout/site-footer";
import {WorkspacePreview} from "@/components/home/workspace-preview";

export default async function HomePage() {
  const t = await getTranslations("Home");
  return (
    <div id="top" className="landing-shell">
      <a href="#main" className="skip-link">{t("skip")}</a>
      <SiteHeader />
      <main id="main">
        <section id="idea" className="landing-hero" aria-labelledby="hero-title">
          <p className="hero-kicker"><span aria-hidden="true">✳</span> {t("eyebrow")}</p>
          <h1 id="hero-title" className="hero-title">{t("headlineFirst")}<br /><span>{t("headlineSecond")}</span></h1>
          <WorkspacePreview />
          <div className="hero-bottom">
            <p className="hero-description">{t("description")}</p>
            <Link className="hero-cta" href="/workspace">{t("primaryCta")}<span><ArrowUpRight size={18} aria-hidden="true" /></span></Link>
            <Link className="workspace-entry" href="#next">{t("workspaceCta")} <ArrowUpRight size={13} aria-hidden="true" /></Link>
            <p className="preview-note">{t("previewDisclaimer")}</p>
          </div>
          <div className="hero-baseline"><span>{t("baselineLeft")}</span><span className="baseline-center">CHARACTERS · CONNECTIONS · OTHER WORLDS</span><span>{t("baselineRight")}</span></div>
        </section>
        <section id="foundation" className="editorial-section" aria-labelledby="editorial-title">
          <div className="section-index"><span>01 / {t("foundationEyebrow")}</span><ArrowDownRight size={26} strokeWidth={1} aria-hidden="true" /></div>
          <div className="editorial-copy"><h2 id="editorial-title">{t("foundationFirst")}<br /><span>{t("foundationSecond")}</span></h2><p>{t("foundationText")}</p></div>
        </section>
        <section id="next" className="build-note" aria-labelledby="build-title"><div><span className="build-dot" aria-hidden="true" />{t("stageLabel")}</div><h2 id="build-title">{t("stageTitle")}</h2><p>{t("stageDescription")}</p></section>
      </main>
      <SiteFooter />
    </div>
  );
}
