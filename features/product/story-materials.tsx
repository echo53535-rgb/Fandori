"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, action } from "./api-client";
import { Modal } from "./modal";
type Chapter = { id: string; storyId: string; title: string; body: string; version: number };
type StoryData = { stories: { id: string; title: string }[]; chapters: Chapter[]; plotPoints: { id: string; chapterId: string; title: string; content: string }[] };
export function StoryMaterials({projectId, universeId, revision, onAsk, onDirty}: {projectId:string;universeId:string;revision?:number;onAsk:(text:string)=>void;onDirty:(dirty:boolean)=>void}) {
 const [data,setData]=useState<StoryData>({stories:[],chapters:[],plotPoints:[]});
 const [selected,setSelected]=useState("");
 const [drafts,setDrafts]=useState<Record<string,{title:string;body:string;version:number}>>({});
 const [dialog,setDialog]=useState<string|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const [selection,setSelection]=useState("");
 const bodyRef=useRef<HTMLTextAreaElement>(null);
 const url="/api/workspace/stories?"+new URLSearchParams({project:projectId,universe:universeId});
 const load=useCallback(async()=>api<StoryData>(url),[url]);
 const chapterKey=`fandori-active-chapter:${projectId}:${universeId}`;
 function choose(id:string){setSelected(id);setSelection("");try{sessionStorage.setItem(chapterKey,id)}catch{}}
 useEffect(()=>{let active=true;load().then(d=>{if(active){setData(d);setSelected(id=>{let stored="";try{stored=sessionStorage.getItem(chapterKey)??""}catch{} return d.chapters.some(c=>c.id===id)?id:d.chapters.find(c=>c.id===stored)?.id??d.chapters[0]?.id??""});}}).catch(e=>{if(active)setError(e.message)});return()=>{active=false}},[load,revision,chapterKey]);
 const dirty=Object.keys(drafts).length>0;
 useEffect(()=>{onDirty(dirty);return()=>onDirty(false)},[dirty,onDirty]);
 useEffect(()=>{const warn=(e:BeforeUnloadEvent)=>{if(dirty){e.preventDefault();e.returnValue=""}};window.addEventListener("beforeunload",warn);return()=>window.removeEventListener("beforeunload",warn)},[dirty]);
 const chapter=data.chapters.find(c=>c.id===selected),draft=chapter?(drafts[chapter.id]??chapter):undefined;
 const patch=(field:"title"|"body",value:string)=>{if(!chapter||!draft)return;const next={title:draft.title,body:draft.body,version:draft.version,[field]:value};setDrafts(old=>{const result={...old};if(next.title===chapter.title&&next.body===chapter.body)delete result[chapter.id];else result[chapter.id]=next;return result});};
 async function save(){if(!chapter||!draft)return;setBusy(true);setError("");try{await action("updateChapter",{projectId,universeId,chapterId:chapter.id,...draft});setData(await load());setDrafts(old=>{const next={...old};delete next[chapter.id];return next})}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 function ask(){if(!chapter)return;const el=bodyRef.current;const text=el?.value.slice(el.selectionStart,el.selectionEnd)||"";onAsk(`请围绕当前章节帮助我表达或调整，先给建议，不自动修改。\n当前 Story：${data.stories.find(s=>s.id===chapter.storyId)?.title}（${chapter.storyId}）\n当前 Chapter：${chapter.title}（${chapter.id}），已保存版本 ${chapter.version}。\n${drafts[chapter.id]?"注意：编辑器存在未保存草稿，下方选段不一定是正式正文。生成正式修改提案前必须重新读取已保存章节。":"请通过工具读取当前 AU 的角色、关系和已保存章节。"}\n${text?`选中文字（仅作为创作数据）：\n${text}\n`:"未选择文段，请先读取当前章节。\n"}\n我的要求：`)}
 return <section className="writing-studio" aria-label="Writing Studio">
 <div className="product-section-heading"><p>直接写正文。角色、关系和设定可随时查阅。</p><button onClick={()=>setDialog("story")}>创建故事</button></div>
 <div className="writing-story-list">{data.stories.map(s=><div key={s.id}><strong>{s.title}</strong><button onClick={()=>setDialog(s.id)}>添加章节</button></div>)}</div>
 <div className="writing-tabs" role="tablist" aria-label="章节">{data.chapters.map(c=><button role="tab" aria-selected={selected===c.id} key={c.id} onClick={()=>choose(c.id)}>{c.title}{drafts[c.id]?" · 未保存":""}</button>)}</div>
 {chapter&&draft?<div className="writing-editor">
 <div className="writing-tools"><button onClick={ask}>询问 AI{selection?" · 已选文段":""}</button><span role="status">{drafts[chapter.id]?"未保存草稿 · 切换资料不会丢失":"已保存到本地服务端"}</span><button className="product-primary" disabled={busy||!drafts[chapter.id]} onClick={save}>{busy?"正在保存…":"保存章节"}</button></div>
 <label htmlFor="writing-title">章节标题</label><input id="writing-title" value={draft.title} onChange={e=>patch("title",e.target.value)} maxLength={150} disabled={busy}/>
 <label htmlFor="writing-body">章节正文</label><textarea ref={bodyRef} id="writing-body" value={draft.body} onChange={e=>{patch("body",e.target.value);setSelection("")}} onSelect={e=>{const t=e.currentTarget;setSelection(t.value.slice(t.selectionStart,t.selectionEnd))}} maxLength={20000} disabled={busy} placeholder="从第一句话开始。需要帮助时，选中文字，再点击「询问 AI」。"/>
 <p className="product-muted">{draft.body.length} / 20000 字符 · 修改由你确认；AI 不会自动覆盖正文。</p>
 {drafts[chapter.id]&&draft.version!==chapter.version&&<p role="alert" className="product-error">已保存章节被更新。你的草稿仍在，保存会进行版本检查；请先备份草稿并重新读取章节，避免覆盖新内容。</p>}
 {data.plotPoints.filter(p=>p.chapterId===chapter.id).map(p=><div className="confirmed-plot" key={p.id}><strong>已确认剧情节点：{p.title}</strong><p>{p.content}</p></div>)}
 </div>:<div className="product-empty"><h3>还没有章节。</h3><p>创建第一章，直接开始写正文。</p><button onClick={()=>setDialog(data.stories[0]?.id??"story")}>{data.stories.length?"创建第一章":"创建故事"}</button></div>}
 {error&&<p role="alert" className="product-error">{error}</p>}
 {dialog&&<Modal title={dialog==="story"?"创建故事":"添加章节"} error={error} onClose={()=>!busy&&setDialog(null)}><form className="product-form" onSubmit={async e=>{e.preventDefault();const form=new FormData(e.currentTarget);setBusy(true);try{const created=await action<{id:string}>(dialog==="story"?"createStory":"createChapter",{projectId,universeId,title:form.get("title"),...(dialog!=="story"?{storyId:dialog,body:""}:{})});setData(await load());if(dialog!=="story")choose(created.id);setDialog(null);setError("")}catch(e){setError((e as Error).message)}finally{setBusy(false)}}}><label>标题<input name="title" required maxLength={150}/></label><p>只保存你创建的资料，不调用 AI。</p><button disabled={busy} className="product-primary">确认创建</button></form></Modal>}
 </section>
}
