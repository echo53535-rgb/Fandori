import {getTranslations} from "next-intl/server";
import {ArrowUpRight} from "lucide-react";

export async function WorkspacePreview() {
  const t = await getTranslations("Home");
  return (
    <figure className="card-stage" aria-label={t("previewLabel")}>
      <span className="margin-tag tag-left" aria-hidden="true">{t("leftTag")}</span>
      <span className="margin-tag tag-right" aria-hidden="true">{t("rightTag")}</span>
      <article className="creative-card card-relations">
        <div className="card-meta"><span>RELATIONSHIPS</span><span>02</span></div>
        <h2>{t("relationTitle")}</h2>
        <svg className="relation-art" viewBox="0 0 220 174" fill="none" aria-hidden="true"><path d="M46 54C156-4 184 48 172 112 163 162 61 186 46 54Z" stroke="#c94138" strokeWidth="2" strokeDasharray="4 4"/><path d="M42 54C76 69 114 122 175 113" stroke="#c94138" strokeWidth="2"/><circle cx="42" cy="54" r="20" fill="#eee4d5" stroke="#28241f"/><circle cx="175" cy="113" r="20" fill="#eee4d5" stroke="#28241f"/><text x="42" y="60" textAnchor="middle" fill="#28241f" fontSize="17" fontFamily="serif">A</text><text x="175" y="119" textAnchor="middle" fill="#28241f" fontSize="17" fontFamily="serif">B</text><path d="m95 86 14 3-3-14" stroke="#c94138" strokeWidth="2"/></svg>
        <p className="card-small">{t("relationNote")}</p>
        <div className="card-bottom"><span>{t("relationFooter")}</span><span>↗</span></div>
      </article>
      <article className="creative-card card-character">
        <div className="card-meta"><span>CHARACTER STUDY</span><span>01</span></div>
        <h2>{t("characterTitle")}</h2>
        <svg className="character-art" viewBox="0 0 220 220" fill="none" aria-hidden="true"><path d="M40 217c3-51 25-74 70-74s66 23 70 74" fill="#d55239"/><path d="m85 136-7 37 32 30 33-30-9-38" fill="#eed4b1"/><ellipse cx="110" cy="90" rx="48" ry="63" fill="#eed4b1"/><path d="M61 92C36 21 102-6 129 24c34-14 50 28 30 64l-9-34c-29 17-49 7-59 0L61 92Z" fill="#353327"/><path d="M69 79c-20-8-17 30 4 29m75-28c21-7 17 27-2 27" fill="#eed4b1"/><path d="m90 87 10-2m23 0 9 2m-24 1-3 20h9m-16 17c7 5 15 5 23-1" stroke="#353327" strokeWidth="2.5" strokeLinecap="round"/><circle cx="96" cy="93" r="2.5" fill="#353327"/><circle cx="126" cy="93" r="2.5" fill="#353327"/><path d="m81 157 29 46-23 14m53-60-30 46 23 14" stroke="#a53228" strokeWidth="2"/></svg>
        <div className="character-caption"><span>{t("characterNote")}</span><span className="mini-star" aria-hidden="true">✳</span></div>
      </article>
      <article className="creative-card card-universe">
        <div className="card-meta"><span>ALTERNATE UNIVERSE</span><ArrowUpRight size={15} aria-hidden="true" /></div>
        <h2>{t("universeTitleFirst")}<br /><em>{t("universeTitleSecond")}</em></h2>
        <svg className="universe-art" viewBox="0 0 220 157" fill="none" aria-hidden="true"><ellipse cx="110" cy="82" rx="82" ry="32" transform="rotate(-27 110 82)" stroke="#342b47" strokeWidth="1.5"/><circle cx="110" cy="82" r="49" fill="#c3a5ec" stroke="#342b47" strokeWidth="1.5"/><path d="M63 96c37 3 69-12 85-36m-44-25c-20 32-16 64 11 94m-40-79c31 14 55 39 57 75" stroke="#342b47" strokeWidth="1.5"/><path d="M32 91c21 36 109 2 149-48" stroke="#342b47" strokeWidth="1.5"/><path d="m170 120 4-13 4 13 13 4-13 4-4 13-4-13-13-4Z" fill="#342b47"/><circle cx="50" cy="35" r="4" fill="#342b47"/><circle cx="183" cy="28" r="2" fill="#342b47"/></svg>
        <span className="universe-sticker">WHAT IF?</span>
        <div className="card-bottom"><span>{t("universeNote")}</span><span>∞</span></div>
      </article>
      <article className="creative-card card-world">
        <div className="card-meta"><span>WORLD NOTES</span><span>04</span></div>
        <h2>{t("worldTitle")}</h2>
        <div className="world-diagram" aria-hidden="true"><span className="world-frame frame-one"/><span className="world-frame frame-two"/><span className="world-frame frame-three"/><span className="world-point"/></div>
        <div className="world-pair"><span>CANON</span><span>↔</span><span>AU</span></div>
        <p className="card-small">{t("worldNote")}</p>
      </article>
      <article className="creative-card card-story">
        <div className="card-meta"><span>STORY DRAFT</span><span>03</span></div>
        <span className="story-chapter">CHAPTER</span><span className="story-number">03<span>_</span></span>
        <h2>{t("storyTitle")}</h2>
        <div className="story-lines" aria-hidden="true"><span/><span/><span/><span/></div>
        <div className="card-bottom"><span>{t("storyFooter")}</span><span>↗</span></div>
      </article>
    </figure>
  );
}
