import {getTranslations} from "next-intl/server";

export async function SiteFooter() {
  const t = await getTranslations("Home");
  return <footer className="site-footer"><a href="#top" className="footer-brand" aria-label={t("homeLabel")}>fandori.</a><span>{t("footerTagline")}</span><span>{t("footerStatus")}</span></footer>;
}
